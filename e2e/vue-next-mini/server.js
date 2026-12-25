#!/usr/bin/env node
import Fastify from 'fastify'
import FastifyVite from '@fastify/vite'
import renderer from './renderer.js'

export async function main(dev) {
  const server = Fastify({ logger: true, ignoreTrailingSlash: true })

  server.decorate('fetchJSON', async (path) => {
    const response = await fetch(`http://localhost:3000${path}`)
    return response.json()
  })

  server.get('/api/todo-list', (_, reply) => {
    reply.send(['Do laundry', 'Respond to emails', 'Write report'])
  })

  server.setErrorHandler((err, req, reply) => {
    console.error(err)
    reply.code(500)
    reply.send(err)
  })

  await server.register(FastifyVite, {
    dev: dev || process.argv.includes('--dev'),
    root: import.meta.dirname,
    renderer,
  })

  await server.vite.ready()

  return server
}

if (process.argv[1] === import.meta.filename) {
  const server = await main()
  await server.listen({ port: 3000 })
}
