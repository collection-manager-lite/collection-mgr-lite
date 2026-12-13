# Database package (@cml/db)

Shared database code used by the staff app, its scripts and the container's start up.

| Path | What it holds |
| --- | --- |
| `src/schema.ts` | Drizzle schema for every table and enum |
| `src/settings.ts` | The settings registry: every Admin configurable default, its type and how saved values merge ([ADR 0010](../../../docs/adr/0010-every-default-lives-in-the-settings-registry.md)) |
| `src/index.ts` | Connection helpers (including the unix socket form used in the container) and re-exports |
| `src/migrate.ts` | Applies migrations, then the grants that stop the app role deleting collection data |
| `migrations/` | SQL migrations made by `npm run db:generate`, including the `public_*` views and triggers |
| `sql/seed-hazard-types.sql` | Starting Hazard types pick list, run by `migrate.ts` after the migrations because it uses an enum value a migration adds (safe to run on every start) |
| `sql/grants.sql` | The no delete grants ([ADR 0006](../../../docs/adr/0006-logical-deletes-enforced-by-the-database.md)) |

Every schema change updates [plans/data-model.md](../../../plans/data-model.md) in the same commit (CLAUDE.md rule 2). Anything the website or API may show must be added to a public view, never read from a base table ([ADR 0007](../../../docs/adr/0007-public-output-reads-only-the-public-views.md)).
