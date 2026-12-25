---
'@fastify/react': major
---

Upgrade `@unhead/react` from `^2.1.13` to `^3.5.5`, dropping the vulnerable `parse5` transitive dependency (`CVE-2026-133245` / `GHSA-wp8c-jm64-5g84`).

**Migration:**

- Update `@unhead/react` to `^3.5.5` in your project's `package.json` to avoid duplicate `@unhead/react` instances (mixing v2 and v3 splits `UnheadContext` between `<UnheadProvider>` and `useHead()`).
- If you use `@unhead/react` APIs directly (such as `useHead()` or `ctx.useHead`), follow the [Unhead v3 migration guide](https://unhead.unjs.io/docs/migration-guide/v3).
