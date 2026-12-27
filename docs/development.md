# Developing Collection Manager Lite

New here? Read [ARCHITECTURE.md](../ARCHITECTURE.md) for the map, [CONTRIBUTING.md](../CONTRIBUTING.md) for the rules and the code documentation standard, and the [Architecture Decision Records](adr/README.md) for why things are the way they are.

All code lives under `/app`, as npm workspaces:

| Folder | What it is |
| --- | --- |
| `app/collection-mgr` | SvelteKit 3 staff app and API (Node adapter, Tailwind, shadcn-svelte components) |
| `app/website` | Astro templates for the static public website, built by Publish website |
| `app/packages/db` | Drizzle schema, migrations, settings registry and defaults |

## Requirements

- Node 22.12 or newer (scripts run TypeScript directly with Node's type stripping)
- PostgreSQL 16
- poppler-utils (`pdftoppm`, `pdfinfo`) for PDF attachment previews; without it attachments still upload but show "No preview"
- ffmpeg for video poster frames; without it videos still upload but have no picture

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
npm run lint             # code documentation: module headers and TSDoc (see CONTRIBUTING.md)
npm run check            # svelte-check type check
npm test                 # unit tests (vitest)
npm run check:help -w collection-mgr   # help topics
npm run build            # runs the help check first
```

CI runs all of these, applies migrations to a fresh database, confirms the app role cannot delete collection data, runs the database tests, and builds and starts the Docker image.

Two more test sets need extra things, so a plain `npm test` skips them:

```
# Database tests (stocktake sync: resends, shared phones, check ins, late scans, Finish racing a sync).
# Needs a migrated database; adds test rows tagged with a random code.
TEST_DATABASE_URL=postgres://cml_app@localhost/collection?host=/var/run/postgresql npm test -w collection-mgr -- tests/stocktake-sync.db.test.ts

# Browser test of the stocktake scan page offline (Chromium through Playwright, which is not an app
# dependency: install it with npx playwright install chromium). Starts the built app on port 4173
# with sign in codes printed to its log, so run a build first and have .env loaded.
npm run build -w collection-mgr && npm run e2e:offline -w collection-mgr
```

## Dependency overrides

`overrides` in `app/package.json` and `app/product-site/package.json` force a fixed version of a package that another package still pins to a vulnerable one. Remove an entry once `npm ls <package>` shows the fixed version without it.

- `css-select`, `css-what` and `domutils` (both files): Astro uses `svgo` 4.1.0, which asks for older versions with high severity advisories in `domutils` (fixed in 4.1.0). Drop them when `svgo` depends on `css-select` 7 or later.
- `runed` (`app/package.json` only): stops it pulling in an old SvelteKit.

After changing an override, run `npm update <package>` as well, because `npm install` can leave the old version in the lock file. CI fails on high or critical advisories (`npm audit --omit=dev --audit-level=high`).

## Database changes

1. Edit `app/packages/db/src/schema.ts`.
2. `npm run db:generate` creates a migration in `app/packages/db/migrations`.
3. Commit the migration. Migrations run automatically when the container starts.

The app connects as a role with no DELETE permission on collection tables (`sql/grants.sql`). Retire records with an `active` flag or a status instead.

## Settings and defaults

Every default an Admin might want to change lives in `app/packages/db/src/settings.ts`. Read settings on the server with `getSetting('group')` and save them with `saveSetting('group', patch, userId)`, which also writes the change history. Never hard code a default in a page.

## In-app help

Every page declares a help topic with `helpTopic="topic-id"` (usually on its `PageHeader`), and dashboard cards do the same. Topics are Markdown files in `app/collection-mgr/src/help/en/<topic-id>.md` with a `title:` in their front matter. The build fails when a page has no topic, a topic file is missing, or a topic is not used anywhere (mark general topics `standalone: true`). Link between topics with `[text](help:topic-id)`.

Show a screenshot with `![Alt text](screen:name)`. Screenshots are taken from the sample data into [docs/screenshots](screenshots/README.md) and copied into the app (and the product website) with `npm run screenshots:sync`; the build also fails when a topic shows a missing screenshot or a screenshot is not shown anywhere.

## UI components

Components in `app/collection-mgr/src/lib/components/ui/` come from the [shadcn-svelte CLI](https://www.shadcn-svelte.com/docs/cli). `components.json` points the CLI at the `#lib` aliases, so add a component from `app/collection-mgr` with:

```sh
npx shadcn-svelte@latest add dialog
```

The files are ours once added, so small edits are fine. Local edits so far: `alert` and `badge` have extra `success` and `warning` variants that use the `--success` and `--warning` tokens in `src/app.css`. Re-running `add --overwrite` on those two would drop the variants. Use `native-select` for plain dropdowns.

Tables use `DataTable` from `#lib/components/data-table/` (built on the shadcn-svelte `data-table` helpers and `@tanstack/table-core`). Give each table a unique `id`, a list of columns (`value` for browser sorting and filtering, `filter: 'text' | 'select'`), and a `cell` snippet for rich cells. Pass `server={list}` for server paged lists: sorting and filters then live in the address (`sort`, `dir`, `size` and one parameter per filtered column), and the load function reads them with `tableQuery()` from `#lib/table.ts`, accepting only listed sort keys. Views are remembered per user in `localStorage`. The current shadcn-svelte CLI defaults to a registry style without `data-table`; it was added with `npx shadcn-svelte@latest add https://shadcn-svelte.com/registry/data-table.json`. Theme colours follow the shadcn token names and take the brand colours from Settings, Branding.

## SvelteKit 3 notes

- Import shared code with `#lib/...` and include the file extension (`#lib/server/db.ts`).
- Environment variables are read from `process.env` on the server; in development `vite.config.ts` loads `.env`.
- Build environment flags come from `$app/env`.

## Public website

The staff app builds the website when someone presses **Publish website** (`src/lib/server/site.ts`):

1. `site-data.ts` reads only the public view (`public_object`, `public_media`, `public_collection_group`, `public_location`, defined in `packages/db/migrations/0004_public_view.sql`, plus `public_story` and `public_attachment` in `0006_public_stories_attachments.sql`, and `public_user_field` with the `website_fields` columns in `0020_user_fields.sql`) into a snapshot. Never read base tables for website data.
2. The Astro project in `app/website` is copied to `SITE_DIR/work/<build>` (files in `SITE_TEMPLATES_DIR` are copied over `src/` as overrides), the snapshot is written as `site-data.json`, and `astro build` writes to `SITE_DIR/builds/<build>`.
3. Public image sizes and logos are copied in, Pagefind indexes the result, and the `current` link is switched to the new build (the old one becomes `previous` for rollback).
4. `SITE_DIR/live` points at `current` only while the Public website switch is on. Caddy serves `live` and sends `/admin`, `/api` and `/healthz` to the app.

Staff can preview the current build at `/admin/website/preview/` even while the website is off. To work on templates alone, run `npm run dev -w website`; it uses `app/website/sample-data.json` (the Hitchhiker sample, so images show as missing). Paging works in that mode, but searching and filtering the Objects list need the browse index made at publish, so test them through the staff preview. In development set `SITE_DIR=./.data/site` in `.env`.

## Docker

```
docker build -t collection-mgr-lite .
docker run -p 8080:80 -v ./data:/data collection-mgr-lite
```

See `docker/entrypoint.sh` for start up (database, migrations, setup code) and `docker/Caddyfile` for HTTPS and routing.

## Releases

Pushing a version tag on a commit that is on `main` builds the Docker image and publishes it to GitHub Container Registry as `ghcr.io/collection-manager-lite/collection-mgr-lite`. The workflow is `.github/workflows/release.yml`.

To cut a release:

1. Add a changelog entry for the new version at the top of `app/product-site/src/data/changelog.ts` (version, date, a short plain title and one paragraph for non technical readers), commit it to `main` and push. The product site's Changelog page shows it once Vercel rebuilds. See CLAUDE.md rule 14.

2. Make sure `main` is green in CI and you are on the commit you want to release:

   ```
   git checkout main
   git pull
   ```

3. Tag it and push the tag:

   ```
   git tag -a v1.2.3 -m "Collection Manager Lite 1.2.3"
   git push origin v1.2.3
   ```

4. Watch the **Release image** run under the repository's Actions tab. It checks the tag is on `main`, builds and health checks the image, then publishes it for amd64 and arm64 (arm64 is built under emulation, so it takes a while). When the image is published, the **GitHub Release** job creates a Release for the tag, titled and described from the changelog entry (`.github/scripts/release-notes.mjs`). It fails if no changelog entry lists the version, so add the entry first.

What gets published:

| Tag pushed | Image tags |
| --- | --- |
| `v1.2.3` | `1.2.3`, `1.2` and `latest` |
| `v1.3.0-rc.1` (pre-release) | `1.3.0-rc.1` only |

The version without the `v` is passed to the build as `APP_VERSION`, which Settings, About shows. A tag on a commit that is not on `main` fails the run and publishes nothing. To redo a failed release, fix the problem on `main`, then delete and recreate the tag on the new commit (`git tag -d v1.2.3`, `git push origin :refs/tags/v1.2.3`, then tag again).

The package `ghcr.io/collection-manager-lite/collection-mgr-lite` is public (since 13 December 2026), so anyone can pull it without signing in. A new package starts out private, so if the image is ever renamed, an owner sets it to public under the organisation's **Packages**, `collection-mgr-lite`, **Package settings**, **Change visibility**.
