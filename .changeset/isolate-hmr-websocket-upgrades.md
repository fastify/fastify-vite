---
'@fastify/vite': patch
---

Isolate Vite HMR WebSocket upgrades from other server upgrade listeners (such as `@fastify/websocket`) and respect explicit `server.hmr`/`server.ws` configuration in development mode.
