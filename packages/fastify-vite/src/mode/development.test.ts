import { randomBytes } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import Fastify from 'fastify'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ModuleRunner } from 'vite/module-runner'

// Mock vite before importing the module under test
vi.mock('vite', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vite')>()
  return {
    ...actual,
    createServerModuleRunner: vi.fn(),
  }
})

import { createServerModuleRunner } from 'vite'
import fastifyVite from '../index.ts'
import { loadEntries } from './development.ts'

describe('loadEntries', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should reuse existing runners instead of creating new ones', async () => {
    const mockRunner = {
      import: vi.fn().mockResolvedValue({ default: { routes: [] } }),
      close: vi.fn(),
    } as unknown as ModuleRunner

    vi.mocked(createServerModuleRunner).mockReturnValue(mockRunner)

    const mockDecoration = {
      devServer: {
        environments: {
          client: {},
          ssr: { name: 'ssr' },
        },
      },
      entries: {},
      runners: undefined as Record<string, ModuleRunner> | undefined,
    }

    const mockConfig = {
      spa: false,
      viteConfig: {
        root: '/test',
        plugins: [{ name: 'vite-fastify', config: vi.fn() }] as unknown[],
        environments: {
          ssr: {
            build: {
              rollupOptions: {
                input: { index: '/test/server.js' },
              },
            },
          },
        },
      },
      virtualModulePrefix: 'virtual:',
      prepareClient: vi.fn().mockResolvedValue({}),
    }

    // Simulate multiple requests calling loadEntries
    // @ts-expect-error - mock object doesn't match full type
    await loadEntries(mockDecoration, mockConfig)
    // @ts-expect-error - mock object doesn't match full type
    await loadEntries(mockDecoration, mockConfig)
    // @ts-expect-error - mock object doesn't match full type
    await loadEntries(mockDecoration, mockConfig)

    // createServerModuleRunner should only be called once for the 'ssr' environment
    expect(createServerModuleRunner).toHaveBeenCalledTimes(1)

    // The same runner should be reused
    expect(mockDecoration.runners?.ssr).toBe(mockRunner)
  })

  it('should skip runner creation in SPA mode', async () => {
    const mockDecoration = {
      devServer: { environments: { client: {}, ssr: {} } },
      entries: {},
      runners: undefined as Record<string, ModuleRunner> | undefined,
    }

    const mockConfig = {
      spa: true, // SPA mode
      viteConfig: { root: '/test', plugins: [] as unknown[] },
    }

    // @ts-expect-error - mock object doesn't match full type
    await loadEntries(mockDecoration, mockConfig)

    expect(createServerModuleRunner).not.toHaveBeenCalled()
  })
})

function sendUpgradeRequest(
  port: number,
  path: string,
  protocol?: string,
): Promise<{ statusCode?: number; upgraded: boolean }> {
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: '127.0.0.1',
      port,
      path,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
        ...(protocol ? { 'Sec-WebSocket-Protocol': protocol } : {}),
      },
    })
    req.on('upgrade', (_res, socket) => {
      socket.destroy()
      resolve({ statusCode: 101, upgraded: true })
    })
    req.on('response', (res) => {
      res.resume()
      resolve({ statusCode: res.statusCode, upgraded: false })
    })
    req.on('error', reject)
    req.end()
  })
}

async function createTempSpaApp(viteConfigContent: string): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'fastify-vite-dev-'))
  await writeFile(join(root, 'index.html'), '<!doctype html><html><body></body></html>', 'utf8')
  await writeFile(join(root, 'vite.config.js'), viteConfigContent, 'utf8')
  return root
}

describe('setup HMR WebSocket isolation', () => {
  it('isolates Vite HMR upgrades from other server upgrade listeners regardless of registration order', async () => {
    const root = await createTempSpaApp('export default {}\n')
    const server = Fastify()
    const externalUpgrades: string[] = []
    const originalEmit = server.server.emit

    // Simulate a plugin (e.g. @fastify/websocket) registered before server.vite.ready()
    server.server.on('upgrade', (req, socket) => {
      externalUpgrades.push(`before:${req.url ?? ''}`)
      if (req.url?.startsWith('/ws')) {
        socket.end(
          'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n',
        )
      } else {
        socket.destroy()
      }
    })

    try {
      await server.register(fastifyVite, { root, dev: true, spa: true })
      await server.vite.ready()

      // Simulate a listener registered after server.vite.ready()
      server.server.on('upgrade', (req) => {
        externalUpgrades.push(`after:${req.url ?? ''}`)
      })

      await server.listen({ port: 0, host: '127.0.0.1' })
      const { port } = server.server.address() as AddressInfo

      const token = server.vite.devServer!.config.webSocketToken
      const hmrResult = await sendUpgradeRequest(port, `/?token=${token}`, 'vite-hmr')
      expect(hmrResult).toEqual({ statusCode: 101, upgraded: true })

      const pingResult = await sendUpgradeRequest(port, '/', 'vite-ping')
      expect(pingResult).toEqual({ statusCode: 101, upgraded: true })

      expect(externalUpgrades).toEqual([])

      const customWsResult = await sendUpgradeRequest(port, '/ws')
      expect(customWsResult).toEqual({ statusCode: 101, upgraded: true })
      expect(externalUpgrades).toEqual(['before:/ws', 'after:/ws'])
    } finally {
      await server.close()
      expect(server.server.emit).toBe(originalEmit)
      await rm(root, { recursive: true, force: true })
    }
  })

  it('keeps isolating Vite HMR upgrades after devServer.restart()', async () => {
    const root = await createTempSpaApp('export default {}\n')
    const server = Fastify()
    const externalUpgrades: string[] = []
    const originalEmit = server.server.emit

    server.server.on('upgrade', (req, socket) => {
      externalUpgrades.push(req.url ?? '')
      if (req.url?.startsWith('/ws')) {
        socket.end(
          'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n',
        )
      } else {
        socket.destroy()
      }
    })

    try {
      await server.register(fastifyVite, { root, dev: true, spa: true })
      await server.vite.ready()
      await server.listen({ port: 0, host: '127.0.0.1' })
      const { port } = server.server.address() as AddressInfo

      await server.vite.devServer!.restart()

      const token = server.vite.devServer!.config.webSocketToken
      const hmrResult = await sendUpgradeRequest(port, `/?token=${token}`, 'vite-hmr')
      expect(hmrResult).toEqual({ statusCode: 101, upgraded: true })

      const pingResult = await sendUpgradeRequest(port, '/', 'vite-ping')
      expect(pingResult).toEqual({ statusCode: 101, upgraded: true })

      expect(externalUpgrades).toEqual([])

      const customWsResult = await sendUpgradeRequest(port, '/ws')
      expect(customWsResult).toEqual({ statusCode: 101, upgraded: true })
      expect(externalUpgrades).toEqual(['/ws'])
    } finally {
      await server.close()
      expect(server.server.emit).toBe(originalEmit)
      await rm(root, { recursive: true, force: true })
    }
  })
})
