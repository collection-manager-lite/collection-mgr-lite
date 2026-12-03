# Developing Collection Manager Lite

All code lives under `/app`, as npm workspaces:

| Folder | What it is |
| --- | --- |
| `app/collection-mgr` | SvelteKit 3 staff app and API (Node adapter, Tailwind, shadcn-svelte style components built on bits-ui) |
| `app/website` | Astro static public website (skeleton until Phase 2) |
| `app/packages/db` | Drizzle schema, migrations, settings registry and defaults |

## Requirements

- Node 22.12 or newer (scripts run TypeScript directly with Node's type stripping)
- PostgreSQL 16

## First run

```
cd app
npm install
cp collection-mgr/.env.example collection-mgr/.env    # then edit DATABASE_URL and the secrets
createdb collection
createuser cml_app
MIGRATION_DATABASE_URL=postgres://postgres@localhost/collection APP_DB_ROLE=cml_app npm run db:migrate
npm run mail:dev -w collection-mgr     # local mail server on port 2525, in another terminal
npm run dev
```

Open http://localhost:5173/admin. In the setup wizard use mail server `localhost`, port `2525`, security None; emails (including sign in codes) are printed by `mail:dev` and saved in `collection-mgr/.data/mail`.

## Checks

```
npm run check            # svelte-check type check
npm test                 # unit tests (vitest)
npm run check:help -w collection-mgr   # help topics
npm run build            # runs the help check first
```

CI runs all of these, applies migrations to a fresh database, confirms the app role cannot delete collection data, and builds and starts the Docker image.

## Database changes

1. Edit `app/packages/db/src/schema.ts`.
2. `npm run db:generate` creates a migration in `app/packages/db/migrations`.
3. Commit the migration. Migrations run automatically when the container starts.

The app connects as a role with no DELETE permission on collection tables (`sql/grants.sql`). Retire records with an `active` flag or a status instead.

## Settings and defaults

Every default an Admin might want to change lives in `app/packages/db/src/settings.ts`. Read settings on the server with `getSetting('group')` and save them with `saveSetting('group', patch, userId)`, which also writes the change history. Never hard code a default in a page.

## In-app help

Every page declares a help topic with `helpTopic="topic-id"` (usually on its `PageHeader`), and dashboard cards do the same. Topics are Markdown files in `app/collection-mgr/src/help/en/<topic-id>.md` with a `title:` in their front matter. The build fails when a page has no topic, a topic file is missing, or a topic is not used anywhere (mark general topics `standalone: true`). Link between topics with `[text](help:topic-id)`.

## SvelteKit 3 notes

- Import shared code with `#lib/...` and include the file extension (`#lib/server/db.ts`).
- Environment variables are read from `process.env` on the server; in development `vite.config.ts` loads `.env`.
- Build environment flags come from `$app/env`.

## Docker

```
docker build -t collection-mgr-lite .
docker run -p 8080:80 -v ./data:/data collection-mgr-lite
```

See `docker/entrypoint.sh` for start up (database, migrations, setup code) and `docker/Caddyfile` for HTTPS and routing.
