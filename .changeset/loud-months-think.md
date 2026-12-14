---
"@fastify/vite": patch
"@fastify/react": patch
"@fastify/vue": patch
---

Update runtime dependencies to address security advisories:

- `@fastify/vite`: bump `@fastify/static` to `^10.1.12` (resolves `glob`, `minimatch`, and `brace-expansion` advisories)
- `@fastify/react`, `@fastify/vue`: bump `devalue` to `^5.9.4` (resolves `devalue` advisories)
