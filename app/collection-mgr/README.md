# Staff app (collection-mgr)

The SvelteKit staff app that people use to manage the collection, plus the read only open API (`/api/v1`), the health check (`/healthz`) and the background job workers. It runs on the Node adapter inside the container, behind Caddy.

| Folder | What it holds |
| --- | --- |
| `src/hooks.server.ts` | Every request passes through here: session, body limit, setup and role guard, security headers; starts background work |
| `src/routes/admin` | Staff pages. `(app)` holds pages with the side menu; the others are print pages, file downloads and JSON endpoints |
| `src/routes/api` | The open API (`v1`) and private calendar feeds |
| `src/lib/server` | Business rules, one module per area ([index](src/lib/server/README.md)) |
| `src/lib` | Code shared by browser and server: formatting, numbering, barcodes, offline stocktake storage |
| `src/lib/components` | `ui/` holds shadcn-svelte components (generated, then ours); the rest are app components such as `DataTable` |
| `src/help/en` | In-app help topics, one Markdown file per page |
| `src/service-worker.ts` | Keeps the stocktake scan page working offline |
| `scripts` | Help check, sample data loader, recovery, screenshot sync and a local mail server |
| `seed` | Sample data ([README](seed/README.md)) |
| `tests` | Vitest unit tests, plus database and browser tests that need extra setup ([README](tests/README.md)) |

Routes stay thin: a `+page.server.ts` reads the form, calls a function in `src/lib/server`, and turns its rule error into a form message. Each route file opens with a header that says what the page is for and lists its actions.

Run `npm run dev` from `/app` after the steps in [docs/development.md](../../docs/development.md).
