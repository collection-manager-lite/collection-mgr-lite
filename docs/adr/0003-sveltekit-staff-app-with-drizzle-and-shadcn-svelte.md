# 3. SvelteKit staff app with Drizzle and shadcn-svelte

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decided by:** the Team

## Context

The staff app needs server rendered pages, forms that work without much client code, an API, and a clean, simple UI that volunteers can learn without training.

## Decision

Build the staff app and API as one SvelteKit app on the Node adapter, with Drizzle ORM for typed database access and SQL migrations, shadcn-svelte components on Tailwind for the UI, and TypeScript run directly by Node's type stripping for scripts. Routes stay thin; business rules live in `src/lib/server`, one module per area.

## Consequences

- One language (TypeScript) from database schema to page.
- shadcn-svelte components are copied into `src/lib/components/ui/` and become our code; local edits are listed in `docs/development.md`.
- Server modules can be unit tested without a browser.
