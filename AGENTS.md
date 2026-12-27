# AGENTS.md

Standing rules for anyone (people or AI coding assistants) working in this repository. Read this before making changes.

## What this is

Collection Manager Lite: a free, open source collection manager for small museums, councils and private collections. Its workflows are inspired by Spectrum 5.1 and it stays much simpler than the large commercial systems.

The full design is in [plans/design-plan-v1.0.md](plans/design-plan-v1.0.md) and the database is explained in [plans/data-model.md](plans/data-model.md). New developers start with [ARCHITECTURE.md](ARCHITECTURE.md), [CONTRIBUTING.md](CONTRIBUTING.md) and the decision records in [docs/adr](docs/adr/README.md). Mockups are in [design/](design/). Loans, stocktake and object handling (hazard flags) are built. The Admin dashboard is on the backlog, and aggregator exports are out of scope: do not build them until the Team asks.

## Licence

AGPL-3.0-only, © 2026 The Collection Mgr - Lite Team. The full text is in [LICENSE](LICENSE). Every `package.json` declares `"license": "AGPL-3.0-only"`; keep new packages and dependencies compatible with it (avoid licences that conflict with AGPL-3.0, such as proprietary or GPL-2.0-only code).

## Stack

- **Staff app:** SvelteKit (Node adapter), shadcn-svelte, Tailwind. Very clean and simple UI.
- **Database:** PostgreSQL inside the single Docker container, accessed with Drizzle. Background jobs use pg-boss.
- **Public website:** static site built with Astro from Public records only, when someone clicks "Publish website" (optional auto publish, off by default). Pagefind for search. Branding and style are written into the Astro config at build time.
- **Open API:** read only REST under `/api/v1`, served live by the staff app, off by default. IIIF Presentation 3.0 manifests are served under `/api/v1/iiif`.
- **Auth:** Better Auth Email OTP only (passwordless). SMTP settings live in Admin settings.
- **Media:** files on the `/data/media` volume, never in the database. sharp (libvips) for image sizes, ffmpeg for video poster frames, poppler and pdf.js for PDF attachments.
- **Container:** one Docker image with Caddy (automatic HTTPS), Node and PostgreSQL. All state lives in one `/data` volume: `db`, `media`, `site`, `site-templates`, `backups`, `secrets` and `caddy`.

## Repository layout

```
/app/collection-mgr   SvelteKit staff app and API
/app/website          Astro public site (per museum, built from Public records)
/app/product-site     Astro product website about Collection Manager Lite itself (hosted separately)
/app/packages         Shared code (db: Drizzle schema, migrations, public views and settings defaults)
/plans                Design plan and data model (Markdown)
/design               Mockups (PNG, static HTML, source)
/docs                 Getting started, install and development guides
/docs/adr             Architecture Decision Records
/deploy/demo          Compose file, nginx config and nightly reset for the public demo server
```

## Standing rules

1. **Help ships with the feature.** Every user facing change updates its in-app help topic, empty state text and field hints in the same commit. The build check for missing or orphaned help topics must stay green.
2. **Plan changes go to the repo.** Whenever the design plan changes, update `plans/design-plan-v1.0.md` and push it. Whenever the schema changes, update `plans/data-model.md` in the same commit.
3. **Mockups go to the repo.** Every mockup, once produced, is added under `/design` with PNGs, static HTML and its source.
4. **All defaults are configurable in Admin.** Nothing is hard coded: units (metric), date format (YYYY-MM-DD), time zone, currency, numbering prefixes, media sizes, pick lists and similar defaults are starting values an Admin can change in Settings.
5. **No em dashes.** Not in code comments, UI text, help, docs or commit messages.
6. **Reports use the Minto pyramid.** Lead with the answer, then the supporting points.
7. **Ask when unsure.** If you are less than 95% sure what is wanted, ask a clarifying question before proceeding. Above that, proceed and say what you assumed.
8. **Logical deletes only.** Records are never physically deleted; status changes instead.
9. **Public only means Public.** The website and API read through the single public view, so Private and Restricted data, valuations and contact details never leak.
10. **Keep the getting started guide current.** [docs/getting-started.md](docs/getting-started.md) is the step by step guide to a clean install and bootstrapping data. Any change to installing, the container, the setup wizard, Admin settings used during setup, locations, users, imports (CSV, images zip, JSON), sample data, backups, upgrading or installing the app updates that guide (and [docs/install.md](docs/install.md) where it applies) in the same commit.
11. **Spectrum is inspiration, not a claim.** Say the workflows are "inspired by Spectrum 5.1", never "follows" or "Spectrum Compliant" (only Collections Trust can validate that). Name Spectrum procedures, but never copy or reword Spectrum's text (definitions, units of information, procedure steps) into the app, help or docs; link to [Collections Trust](https://collectionstrust.org.uk/spectrum/) instead. No Spectrum or Collections Trust logos. Spectrum is © Collections Trust and is not Creative Commons.
12. **Credit the Team, never a name.** When recording design decisions, requests, features or fixes in plans, docs, AGENTS.md, help or code comments, write "the Team" (for example "(the Team, 5 December 2026)" or "the Team decided"), never a person's name. Repository paths and URLs that contain a username stay as they are.
13. **Code documentation ships with the code.** Every TypeScript module opens with a header comment (purpose, logic, links); every exported function and class outside route files has TSDoc; comments explain why, not what, and known shortcuts are marked `TODO(debt):`. Any change keeps these current in the same commit, adds an ADR in `docs/adr/` when it changes an architectural choice, and updates `ARCHITECTURE.md`, folder READMEs and the server module index when their facts change. `npm run lint` must stay green. Details in [CONTRIBUTING.md](CONTRIBUTING.md) (the Team, 5 December 2026).
14. **Every tagged release gets a changelog entry.** Before (or in the same push as) tagging `vX.Y.Z` on `main`, add an entry at the top of `app/product-site/src/data/changelog.ts`: version, date (YYYY-MM-DD), a short plain title and one plain language paragraph for non technical readers (museum staff and volunteers). Small patch releases may share one entry. The product site Changelog page reads from that file (the Team, 13 December 2026).
15. **Keep the Contribute page current.** `app/product-site/src/pages/contribute.astro` is the plain language version of [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md), with links to the repository. Any change to how people report problems, suggest features or send pull requests updates both in the same commit (the Team, 13 December 2026).

## Ways of working

- The Team commits straight to `main`. Community contributors send pull requests from a fork, signed off under the DCO (`git commit -s`), and the Team squash merges them after review; see [CONTRIBUTING.md](CONTRIBUTING.md) (the Team, 13 December 2026).
- Write clear commit messages that say what changed and why.
- **No co-author trailers.** Do not add `Co-Authored-By`, session links or any other AI tool co-author or attribution lines to commits (the Team, 2026-12-03).
- Built together by the Team as a project; no time estimates.
- Units are metric and the project is based in Sydney, Australia.
