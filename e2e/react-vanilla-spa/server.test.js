import test from 'node:test'
import assert from 'node:assert'
import { makeBuildTest, makeIndexTest, makeStartFromOutsideTest } from '../test-factories.mjs'
import { main } from './server.js'

const cwd = import.meta.dirname

function makeHtmlContextTest({ dev }) {
  return async () => {
    const server = await main(dev)
    try {
      const custom = await server.inject({ method: 'GET', url: '/custom' })
      assert.strictEqual(custom.statusCode, 200)
      assert.ok(custom.body.includes('<title>Custom SPA Page</title>'))
      assert.ok(
        custom.body.includes('<meta name="description" content="Per-request SPA context" />'),
      )
      assert.ok(!custom.body.includes('SSR content'))

      const index = await server.inject({ method: 'GET', url: '/' })
      assert.strictEqual(index.statusCode, 200)
      assert.ok(!index.body.includes('<title>Custom SPA Page</title>'))
    } finally {
      await server.close()
    }
  }
}

test('react-vanilla-spa', async (t) => {
  await t.test('build production bundle', makeBuildTest({ cwd }))
  await t.test('render index page in production', makeIndexTest({ main }))
  await t.test('render index page in development', makeIndexTest({ main, dev: true }))
  await t.test(
    'pass template context to reply.html in production',
    makeHtmlContextTest({ dev: false }),
  )
  await t.test(
    'pass template context to reply.html in development',
    makeHtmlContextTest({ dev: true }),
  )
  await t.test('start from monorepo root', makeStartFromOutsideTest({ main }))
})
