# @fastify/react

## 2.0.0-rc.1

### Major Changes

- f7c36da: Upgrade `@unhead/react` to v3, add `react-router` v8 support, and move React runtime packages to `peerDependencies` (matching `@fastify/vue` v2). Drops the vulnerable `parse5` transitive dependency (`CVE-2026-133245` / `GHSA-wp8c-jm64-5g84`).
  
  **Breaking changes & migration:**
  
  - `react`, `react-dom`, `react-router`, and `@unhead/react` moved from `dependencies` to `peerDependencies` (with `vite` as an optional peer dependency requiring `^8.0.0`). Ensure all four are installed directly in your project's `package.json`.
  - `@unhead/react` now requires `^3.0.0` (up from `^2.1.13`). Update `@unhead/react` to `^3.5.5` in your project and follow the [Unhead v3 migration guide](https://unhead.unjs.io/docs/migration-guide/v3) if you use it directly.
  - `react-router` now supports `^7.0.0 || ^8.0.0` (starters updated to `^8.5.5`). If upgrading to v8, follow the [React Router v8 release notes](https://github.com/remix-run/react-router/blob/main/CHANGELOG.md#v800) (e.g., replace any remaining `react-router-dom` imports with `react-router`).
  - Minimum supported versions are now `react` / `react-dom` `^19.0.0` (note: `react-router` v8 requires `>=19.2.7` and `@unhead/react` v3 requires `>=19.2.4`).

## 2.0.0-rc.0

### Major Changes

- b8dab6d: Drop support for Node.js 22 (require Node.js `>=24`) and update `@fastify/vite` to require Fastify v6 (`>=6`).

### Patch Changes

- Updated dependencies [b8dab6d]
  - @fastify/vite@11.0.0-rc.0

## 1.2.5

### Patch Changes

- 5a6e60e: Upgrade `youch` to v4 and `devalue` to v6.

## 1.2.4

### Patch Changes

- 2aad18d: Preserve committed route data and metadata when React DevTools inspects `AppRoute`.
- Updated dependencies [ea474b3]
  - @fastify/vite@10.2.0

## 1.2.3

### Patch Changes

- 36031d6: Update runtime dependencies to address security advisories:
  
  - `@fastify/vite`: bump `@fastify/static` to `^10.1.12` (resolves `glob`, `minimatch`, and `brace-expansion` advisories)
  - `@fastify/react`, `@fastify/vue`: bump `devalue` to `^5.9.4` (resolves `devalue` advisories)
- Updated dependencies [36031d6]
  - @fastify/vite@10.1.1

## 1.2.2

### Patch Changes

- Updated dependencies [03cf160]
  - @fastify/vite@10.0.0

## 1.2.1

### Patch Changes

- ea0371d: Fixes multiple route parameters not expanding

## 1.2.0

### Minor Changes

- e72805c: Update `@fastify/react` routing to use `resolvePkgDir` with `config.root`. This ensures that relative paths set in the vite config's `build.outDir` are resolved correctly according to the `FastifyViteOptions` configuration.

### Patch Changes

- Updated dependencies [58d7d59]
  - @fastify/vite@9.2.0

## 1.1.8

### Patch Changes

- 5657db4: Fix React renderer virtual module resolution under Vite 8 and skip preload generation when Vite closes a dev server without a production bundle.

## 1.1.7

### Patch Changes

- 0cba104: Bump to unhead v2.1.13
- 492e392: Upgrade devalue to v5.7.1 (security)

## 1.1.6

### Patch Changes

- 34f6381: Fix html template parsing security issues
- 34f6381: Remove html-rewriter-wasm dependency

  Internal refactor to remove the stale html-rewriter-wasm dependency. No API changes.
  HTML manipulation now uses simple regex operations instead of WebAssembly-based parsing.

- Updated dependencies [34f6381]
- Updated dependencies [34f6381]
- Updated dependencies [34f6381]
- Updated dependencies [34f6381]
- Updated dependencies [34f6381]
- Updated dependencies [34f6381]
- Updated dependencies [34f6381]
- Updated dependencies [34f6381]
- Updated dependencies [34f6381]
- Updated dependencies [34f6381]
- Updated dependencies [34f6381]
- Updated dependencies [34f6381]
  - @fastify/vite@9.0.0

## 1.1.6-rc.1

### Patch Changes

- 8574892: Fix html template parsing security issues
- Updated dependencies [8574892]
  - @fastify/vite@9.0.0-rc.3

## 1.1.6-rc.0

### Patch Changes

- 937226e: Remove html-rewriter-wasm dependency

  Internal refactor to remove the stale html-rewriter-wasm dependency. No API changes.
  HTML manipulation now uses simple regex operations instead of WebAssembly-based parsing.

- Updated dependencies [2b60b32]
- Updated dependencies [41f488a]
- Updated dependencies [54d98d0]
- Updated dependencies [937226e]
- Updated dependencies [c6b8632]
- Updated dependencies [b65fd99]
- Updated dependencies [071a8ca]
- Updated dependencies [a2ef9b6]
  - @fastify/vite@9.0.0-rc.0

## 1.1.5

### Patch Changes

- 20d1a82: #295 fix: return reply in async handlers

## 1.1.4

### Patch Changes

- ad49933: Address polynomial RedDoS issue in route regex identified by CodeQL

## 1.1.3

### Patch Changes

- 58bc70a: Format all files with oxfmt
- Updated dependencies [58bc70a]
  - @fastify/vite@8.2.3
