---
'@fastify/react': major
---

Upgrade `@unhead/react` to v3, add `react-router` v8 support, and move React runtime packages to `peerDependencies` (matching `@fastify/vue` v2). Drops the vulnerable `parse5` transitive dependency (`CVE-2026-133245` / `GHSA-wp8c-jm64-5g84`).

**Breaking changes & migration:**

- `react`, `react-dom`, `react-router`, and `@unhead/react` moved from `dependencies` to `peerDependencies` (with `vite` as an optional peer dependency requiring `^8.0.0`). Ensure all four are installed directly in your project's `package.json`.
- `@unhead/react` now requires `^3.0.0` (up from `^2.1.13`). Update `@unhead/react` to `^3.5.5` in your project and follow the [Unhead v3 migration guide](https://unhead.unjs.io/docs/migration-guide/v3) if you use it directly.
- `react-router` now supports `^7.0.0 || ^8.0.0` (starters updated to `^8.5.5`). If upgrading to v8, follow the [React Router v8 release notes](https://github.com/remix-run/react-router/blob/main/CHANGELOG.md#v800) (e.g., replace any remaining `react-router-dom` imports with `react-router`).
- Minimum supported versions are now `react` / `react-dom` `^19.0.0` (note: `react-router` v8 requires `>=19.2.7` and `@unhead/react` v3 requires `>=19.2.4`) and Node.js `>=22.22.0`.
