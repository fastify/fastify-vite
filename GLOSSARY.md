# Fastify Vite Monorepo

A pnpm workspace housing the `@fastify/vite` plugin, its official framework renderers, standalone starter templates, documentation, and end-to-end test fixtures.

## Language

**Published Package**:
An npm library in `packages/*` released under the `@fastify/*` scope for external consumers.
_Avoid_: App, starter, example

**Starter**:
A standalone template application in `starters/*` copied directly by end users outside the monorepo, so its manifest must use standalone npm version ranges rather than workspace-only references.
_Avoid_: Example, fixture, package

**E2E Fixture**:
An internal test application in `e2e/*` used solely to verify framework and server integration across supported Node.js versions.
_Avoid_: Starter, demo, template

**Catalog**:
A centralized dependency version table in `pnpm-workspace.yaml` shared by internal workspace manifests (`packages/*`, `e2e/*`, `docs/`) and resolved to concrete ranges on publish.
_Avoid_: Lockfile, override
