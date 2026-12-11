# Architecture

Collection Manager Lite is one SvelteKit app and one PostgreSQL database in a single Docker container, with all state in one `/data` folder. The staff app is the only process that writes data; the public website is static files it builds from Public records, and the open API reads the same public views live.

This page is the map for a new developer. The full reasoning is in the [design plan](plans/design-plan-v1.0.md), the tables are in the [data model](plans/data-model.md), and the big choices are recorded as [Architecture Decision Records](docs/adr/README.md).

## The picture

```mermaid
flowchart LR
    staff([Staff browser or installed app])
    public([Public visitor])
    client([API client or IIIF viewer])

    subgraph container[Docker container]
        caddy[Caddy<br/>HTTPS and routing]
        subgraph node[Node: SvelteKit staff app]
            routes[Routes<br/>/admin pages, /api/v1, /healthz]
            lib[Server modules<br/>src/lib/server]
            jobs[pg-boss workers<br/>image sizes, previews,<br/>imports, publishing]
            astro[Astro build<br/>app/website]
        end
        pg[(PostgreSQL<br/>base tables, public views,<br/>pg-boss queue, sessions)]
    end

    subgraph data["/data volume"]
        media[(media)]
        site[(site builds, current and live)]
        backups[(backups)]
    end

    staff -->|/admin| caddy
    client -->|/api/v1| caddy
    public -->|everything else| caddy
    caddy --> routes
    caddy -->|static files| site
    routes --> lib
    lib --> pg
    lib --> media
    lib -->|enqueue| jobs
    jobs --> pg
    jobs --> media
    jobs -->|snapshot from public views only| astro
    astro --> site
    lib --> backups
```

## Moving parts

| Part | Where | What it does |
| --- | --- | --- |
| Caddy | `docker/Caddyfile` | Gets HTTPS certificates, adds security headers, serves the published website from `/data/site/live`, and sends `/admin`, `/api` and `/healthz` to Node. |
| Entrypoint | `docker/entrypoint.sh` | Generates secrets once, starts PostgreSQL, applies a pending restore, takes a pre upgrade dump, runs migrations, prints the setup code, then starts Node and Caddy. |
| Staff app | `app/collection-mgr` | SvelteKit (Node adapter). Pages under `/admin`, the open API under `/api/v1`, the health check under `/healthz`. |
| Request hooks | `app/collection-mgr/src/hooks.server.ts` | Loads the signed in user, limits anonymous request bodies, guards setup, roles and switched off features, and starts background work when the server starts. |
| Server modules | `app/collection-mgr/src/lib/server` | All business rules: one module per area (objects, loans, stocktake, media, site, backups and so on). Routes stay thin and call these. |
| Shared browser code | `app/collection-mgr/src/lib` | Formatting, numbering, barcodes, offline stocktake storage and other code used by both server and browser. |
| UI components | `app/collection-mgr/src/lib/components` | shadcn-svelte components in `ui/` (generated, then ours), plus app components such as `DataTable`, record cards and help. |
| In-app help | `app/collection-mgr/src/help/en` | One Markdown topic per page; `scripts/check-help.ts` fails the build on missing or orphaned topics. |
| Database package | `app/packages/db` | Drizzle schema, SQL migrations, the public views, the no delete grants and the settings registry with every default. |
| Public website | `app/website` | Astro templates. The staff app copies them, writes a snapshot of public data, and runs `astro build` when someone presses Publish website. |
| Product website | `app/product-site` | A separate Astro site about the product itself. Not part of the container. |

## How a request flows

1. Caddy receives the request. Anything that is not `/admin`, `/api` or `/healthz` is a static file from the live website build.
2. `hooks.server.ts` runs its handles in order: security headers, session lookup (staff paths only; `/api/v1` never looks up a session), the anonymous body limit, then the guard that sends people to setup or sign in and enforces roles.
3. The route's `+page.server.ts` or `+server.ts` validates the form or query and calls one or more functions in `src/lib/server`.
4. Server modules read and write through Drizzle (`db()` in `src/lib/server/db.ts`). Every create, edit and status change also writes an `audit_log` row through `audit()`.
5. Slow work (image sizes, PDF previews, CSV, JSON and eHive imports, publishing) is put on a pg-boss queue and done by a worker in the same Node process.

## Rules the architecture enforces

- **Nothing is deleted.** The app connects as a role with no DELETE permission on collection tables (`app/packages/db/sql/grants.sql`); records change status instead. CI checks the grant.
- **Public only means Public.** The website builder and the open API read only the `public_*` views (defined in migrations `0004`, `0006`, `0008`, `0010` and `0020`). Never read base tables for public output.
- **Defaults live in Settings.** Every default is registered in `app/packages/db/src/settings.ts` and read with `getSetting()`; pages never hard code them.
- **Files live on disk.** Media and attachments are stored under `/data/media` by content hash; the database keeps paths and checksums only.
- **One organisation per container.** Shared hosting runs one container per collection behind a proxy, so the app has no tenancy code.

## Where to start reading

| If you want to change | Start at |
| --- | --- |
| An object page or form | `src/routes/admin/(app)/objects/[number]/+page.server.ts`, then `src/lib/server/objects.ts` |
| A table | `src/lib/components/data-table/` and `src/lib/table.ts` |
| A setting or default | `app/packages/db/src/settings.ts`, then the page under `src/routes/admin/(app)/settings/` |
| User fields (Admin defined extra fields) | `src/lib/user-fields.ts` (types, sections, value rules), `src/lib/server/user-fields.ts`, and `src/lib/components/user-fields/`; see [ADR 0017](docs/adr/0017-user-fields-in-jsonb.md) |
| The database | `app/packages/db/src/schema.ts`, then `npm run db:generate` (see [docs/development.md](docs/development.md)) |
| The public website | `src/lib/server/site.ts` and `site-data.ts`, then `app/website/src` |
| The open API | `src/lib/server/api.ts` and `openapi.ts`, then `src/routes/api/v1` |
| Sign in | `src/lib/server/auth.ts`, `sign-in-limits.ts` and `src/routes/admin/signin` |
| Demo mode (public demo server) | `src/lib/server/demo.ts`, the guard in `src/hooks.server.ts`, and `deploy/demo` for the server setup and nightly reset |
| Background jobs | `src/lib/server/jobs.ts` and the `register*` calls in each module |
| Offline stocktake | `src/lib/stocktake-offline.ts`, `src/service-worker.ts` and `src/routes/admin/stocktake/[id]/sync` |
