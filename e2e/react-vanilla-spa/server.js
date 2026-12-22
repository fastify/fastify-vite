import Fastify from 'fastify'
import FastifyVite from '@fastify/vite'

export async function main(dev) {
  const server = Fastify()

  await server.register(FastifyVite, {
    root: import.meta.dirname,
    dev: dev ?? process.argv.includes('--dev'),
    spa: true,
  })

  server.get('/', (req, reply) => {
    return reply.html()
  })

  server.get('/custom', (req, reply) => {
    return reply.html({
      head: '<title>Custom SPA Page</title><meta name="description" content="Per-request SPA context" />',
      element: 'SSR content',
    })
  })

  await server.vite.ready()
  return server
}

if (process.argv[1] === import.meta.filename) {
  const server = await main()
  await server.listen({ port: 3000 })
}
