import type { IncomingMessage } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join, posix, resolve } from 'node:path'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { createServer, createServerModuleRunner, isRunnableDevEnvironment } from 'vite'
import middie, { type Handler as MiddieHandler } from '@fastify/middie'
import type { ClientModule } from '../types/client.ts'
import type { DevRuntimeConfig } from '../types/options.ts'
import type { RouteDefinition } from '../types/route.ts'
import { hasIterableRoutes, type FastifyViteDecorationPriorToSetup } from './support.ts'

export const hot = Symbol('hotModuleReplacementProxy')

interface HotState {
  client?: ClientModule | null
  routeHash?: Map<string, RouteDefinition>
}

/** Fastify scope after being decorated with hot state */
interface HotScope extends FastifyInstance {
  [hot]: HotState
}

/** Module loaded via ModuleRunner that may have a default export */
interface LoadedEntryModule {
  default?: ClientModule
  [key: string]: unknown
}

interface ViteWsOptions {
  path?: string
}

type UpgradeListener = (...args: unknown[]) => void

/**
 * Mirrors Vite's `hmrBase` calculation in `createWebSocketServer` (`src/node/server/ws.ts`):
 * `config.base` joined with `ws.path` (or legacy `hmr.path`).
 */
function getHmrBasePath(viteConfig: DevRuntimeConfig['viteConfig']): string {
  const base = viteConfig.base ?? '/'
  const serverConfig = viteConfig.server as
    | (DevRuntimeConfig['viteConfig']['server'] & { ws?: ViteWsOptions | false })
    | undefined
  const wsOptions = typeof serverConfig?.ws === 'object' ? serverConfig.ws : undefined
  const hmrOptions = typeof serverConfig?.hmr === 'object' ? serverConfig.hmr : undefined
  const wsPath = wsOptions?.path ?? hmrOptions?.path
  return wsPath ? posix.join(base, wsPath) : base
}

/**
 * Mirrors Vite's `hmrServerWsListener` filter in `createWebSocketServer`
 * (`src/node/server/ws.ts`): only `vite-hmr` and `vite-ping` upgrades whose
 * pathname matches `hmrBase` belong to Vite's WebSocket server.
 */
function isViteHmrUpgrade(req: IncomingMessage, hmrBase: string): boolean {
  const protocol = req.headers['sec-websocket-protocol']
  if (protocol !== 'vite-hmr' && protocol !== 'vite-ping') {
    return false
  }
  try {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost')
    return pathname === hmrBase
  } catch {
    return false
  }
}

/**
 * Tracks Vite's own `'upgrade'` listeners via the `hmr.server` proxy passed to
 * `createServer` (including across `devServer.restart()`, which re-runs
 * `wsServer.on('upgrade', ...)` and `wsServer.off('upgrade', ...)` on that same
 * target) and routes matching `vite-hmr` / `vite-ping` upgrades exclusively to
 * them so plugins like `@fastify/websocket` on `scope.server` do not hijack or
 * close Vite HMR handshakes, regardless of plugin registration order.
 */
function createIsolatedHmrServer(
  httpServer: FastifyInstance['server'],
  getHmrBase: () => string,
): { hmrServer: FastifyInstance['server']; restore: () => void } {
  if (typeof httpServer.emit !== 'function') {
    return { hmrServer: httpServer, restore: () => {} }
  }

  const viteUpgradeListeners = new Set<UpgradeListener>()
  const originalEmit = httpServer.emit

  const wrappedEmit: typeof httpServer.emit = function (
    this: FastifyInstance['server'],
    event: string | symbol,
    ...args: unknown[]
  ): boolean {
    if (event === 'upgrade' && viteUpgradeListeners.size > 0) {
      const req = args[0] as IncomingMessage | undefined
      if (req && isViteHmrUpgrade(req, getHmrBase())) {
        const activeListeners = httpServer.rawListeners('upgrade')
        const matchingListeners = [...viteUpgradeListeners].filter((listener) =>
          activeListeners.includes(listener),
        )
        if (matchingListeners.length > 0) {
          for (const listener of matchingListeners) {
            listener.apply(this, args)
          }
          return true
        }
      }
    }
    return originalEmit.apply(this, [event, ...args] as Parameters<typeof originalEmit>)
  }

  httpServer.emit = wrappedEmit

  const hmrServer = new Proxy(httpServer, {
    get(target, prop, receiver) {
      if (prop === 'on' || prop === 'addListener' || prop === 'prependListener') {
        return (event: string | symbol, listener: UpgradeListener) => {
          if (event === 'upgrade') viteUpgradeListeners.add(listener)
          ;(target as NodeJS.EventEmitter)[prop](event, listener)
          return receiver
        }
      }
      if (prop === 'off' || prop === 'removeListener') {
        return (event: string | symbol, listener: UpgradeListener) => {
          if (event === 'upgrade') viteUpgradeListeners.delete(listener)
          ;(target as NodeJS.EventEmitter)[prop](event, listener)
          return receiver
        }
      }
      const value = Reflect.get(target, prop, target)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })

  return {
    hmrServer,
    restore: () => {
      viteUpgradeListeners.clear()
      if (httpServer.emit === wrappedEmit) {
        httpServer.emit = originalEmit
      }
    },
  }
}

async function loadEntryModulePaths(
  runtimeConfig: DevRuntimeConfig,
): Promise<Record<string, string> | null> {
  if (runtimeConfig.spa) return null

  const { viteConfig } = runtimeConfig
  const result: Record<string, string> = {}

  for (const [envName, env] of Object.entries(viteConfig.environments ?? {})) {
    if (envName === 'client') continue
    const input = env.build?.rollupOptions?.input
    if (!input) continue
    const entry = Object.values(input).find(Boolean) as string | undefined
    if (!entry) continue
    // Strip Vite's \0 virtual module prefix before checking against virtualModulePrefix
    const cleanPath = entry.charCodeAt(0) === 0 ? entry.slice(1) : entry
    result[envName] = cleanPath.startsWith(runtimeConfig.virtualModulePrefix)
      ? cleanPath
      : resolve(viteConfig.root, cleanPath.replace(/^\/+/, ''))
  }
  return Object.keys(result).length > 0 ? result : null
}

export async function loadEntries(
  fastifyViteDecoration: FastifyViteDecorationPriorToSetup,
  config: DevRuntimeConfig,
): Promise<void> {
  // Initialize runners object only once to prevent memory leaks
  // Vite's ModuleRunner.import() automatically returns the latest version after HMR updates
  if (!fastifyViteDecoration.runners) {
    fastifyViteDecoration.runners = {}
  }

  const entryModulePaths = await loadEntryModulePaths(config)

  if (!entryModulePaths) {
    return
  }

  for (const [env, envConfig] of Object.entries(fastifyViteDecoration.devServer!.environments)) {
    if (env === 'client') {
      continue
    }

    // Reuse existing runner or create a new one
    // Use the environment's own runner (RunnableDevEnvironment.runner) where available
    // to avoid creating a second ModuleRunner instance later when @vitejs/plugin-rsc
    // performs cross-environment imports via import.meta.viteRsc.import('ssr', ...).
    let runner = fastifyViteDecoration.runners[env]
    if (!runner) {
      runner = isRunnableDevEnvironment(envConfig)
        ? envConfig.runner
        : createServerModuleRunner(envConfig)
      fastifyViteDecoration.runners[env] = runner
    }

    if (env in entryModulePaths) {
      const entryModule = (await runner.import(entryModulePaths[env])) as LoadedEntryModule
      const clientModule: ClientModule = entryModule.default ?? entryModule
      if (!fastifyViteDecoration.entries![env]) {
        fastifyViteDecoration.entries![env] = { ...clientModule }
      } else {
        Object.assign(fastifyViteDecoration.entries![env], clientModule)
      }
    }
  }
}

export async function setup(
  fastifyViteDecoration: FastifyViteDecorationPriorToSetup,
): Promise<ClientModule | null> {
  const runtimeConfig = fastifyViteDecoration.runtimeConfig as DevRuntimeConfig

  if (!fastifyViteDecoration.scope.hasDecorator('use')) {
    await fastifyViteDecoration.scope.register(middie)
  }

  const httpServer = fastifyViteDecoration.scope?.server
  const { hmrServer, restore: restoreUpgradeEmit } = httpServer
    ? createIsolatedHmrServer(httpServer, () =>
        getHmrBasePath(fastifyViteDecoration.devServer?.config ?? runtimeConfig.viteConfig),
      )
    : { hmrServer: httpServer, restore: () => {} }

  fastifyViteDecoration.devServer = await createServer({
    configFile: runtimeConfig.viteConfig.configFile,
    server: {
      middlewareMode: true,
      hmr: {
        server: hmrServer,
      },
    },
    appType: 'custom',
  })
  // Connect.Server implements the middleware handler interface
  fastifyViteDecoration.scope.use(
    fastifyViteDecoration.devServer.middlewares as unknown as MiddieHandler,
  )

  fastifyViteDecoration.entries = {}

  fastifyViteDecoration.scope.decorate(hot, {})
  // After decoration, the scope has the hot state
  const hotScope = fastifyViteDecoration.scope as HotScope

  fastifyViteDecoration.scope.decorateReply('render', null as never)
  fastifyViteDecoration.scope.decorateReply('html', null as never)

  Object.defineProperty(runtimeConfig, 'hasRenderFunction', {
    writable: false,
    value: typeof runtimeConfig.createRenderFunction === 'function',
  })

  fastifyViteDecoration.scope.addHook(
    'onRequest',
    async (req: FastifyRequest, reply: FastifyReply) => {
      await loadEntries(fastifyViteDecoration, runtimeConfig)
      const clientResult =
        !runtimeConfig.spa &&
        (await runtimeConfig.prepareClient(
          fastifyViteDecoration.entries!,
          fastifyViteDecoration.scope,
          runtimeConfig,
        ))
      const client = clientResult ? (clientResult as ClientModule) : null
      hotScope[hot].client = client
      if (client && hasIterableRoutes(client)) {
        if (!hotScope[hot].routeHash) {
          hotScope[hot].routeHash = new Map<string, RouteDefinition>()
        }
        for (const route of client.routes) {
          if (route.path) {
            hotScope[hot].routeHash.set(route.path, route)
          }
        }
      }
      const { viteConfig } = runtimeConfig
      const indexHtmlPath = join(viteConfig.root, 'index.html')
      const indexHtml = await readFile(indexHtmlPath, 'utf8')
      const transformedHtml = await fastifyViteDecoration.devServer!.transformIndexHtml(
        req.url,
        indexHtml,
      )

      reply.html = await runtimeConfig.createHtmlFunction(
        transformedHtml,
        fastifyViteDecoration.scope,
        runtimeConfig,
      )

      if (runtimeConfig.hasRenderFunction) {
        reply.render = await runtimeConfig.createRenderFunction!(
          hotScope[hot].client!,
          fastifyViteDecoration.scope,
          runtimeConfig,
        )
      }
    },
  )

  fastifyViteDecoration.scope.addHook('onClose', async () => {
    restoreUpgradeEmit()
    // Close all runners to clean up HMR event listeners
    if (fastifyViteDecoration.runners) {
      await Promise.all(
        Object.values(fastifyViteDecoration.runners).map((runner) => runner.close()),
      )
    }
    await fastifyViteDecoration.devServer!.close()
  })

  await loadEntries(fastifyViteDecoration, runtimeConfig)

  const clientResult =
    !runtimeConfig.spa &&
    (await runtimeConfig.prepareClient(
      fastifyViteDecoration.entries!,
      fastifyViteDecoration.scope,
      runtimeConfig,
    ))
  const client = clientResult ? (clientResult as ClientModule) : null

  return client
}
