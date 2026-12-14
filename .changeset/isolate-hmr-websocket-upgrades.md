---
'@fastify/vite': patch
---

Isolate Vite HMR WebSocket upgrades from other server upgrade listeners (such as `@fastify/websocket`) in development mode, including after Vite server restarts.
