# CLAUDE.md

Standing rules for anyone (people or Claude) working in this repository. Read this before making changes.

## What this is

Collection Manager Lite: a free, open source collection manager for small museums, councils and private collections. It follows a simplified version of Spectrum 5.1 and stays much simpler than the large commercial systems.

The full design is in [plans/design-plan-v1.0.md](plans/design-plan-v1.0.md). Mockups are in [design/](design/).

## Licence

AGPL-3.0-only, © 2026 Kevin Read and contributors. The full text is in [LICENSE](LICENSE). Every `package.json` declares `"license": "AGPL-3.0-only"`; keep new packages and dependencies compatible with it (avoid licences that conflict with AGPL-3.0, such as proprietary or GPL-2.0-only code).

## Stack

- **Staff app:** SvelteKit (Node adapter), shadcn-svelte, Tailwind. Very clean and simple UI.
- **Database:** PostgreSQL inside the single Docker container, accessed with Drizzle. Background jobs use pg-boss.
- **Public website:** static site built with Astro from Public records only, when someone clicks "Publish website" (optional auto publish, off by default). Pagefind for search. Branding and style are written into the Astro config at build time.
- **Open API:** read only REST under `/api/v1`, served live by the staff app, off by default.
- **Auth:** Better Auth Email OTP only (passwordless). SMTP settings live in Admin settings.
- **Media:** files on the `/data/media` volume, never in the database. sharp (libvips) for image sizes, ffmpeg for video poster frames, poppler and pdf.js for PDF attachments.
- **Container:** one Docker image with Caddy (automatic HTTPS), Node and PostgreSQL. Volumes: `/data/db`, `/data/media`, `/data/site`, `/data/site-templates`.

## Repository layout

```
/app/collection-mgr   SvelteKit staff app and API
/app/website          Astro public site
/app/packages         Shared code (db: Drizzle schema and public view; ui: shared components)
/plans                Design plan (Markdown)
/design               Mockups (PNG, static HTML, source)
```

## Standing rules

1. **Help ships with the feature.** Every user facing change updates its in-app help topic, empty state text and field hints in the same commit. The build check for missing or orphaned help topics must stay green.
2. **Plan changes go to the repo.** Whenever the design plan changes, update `plans/design-plan-v1.0.md` and push it.
3. **Mockups go to the repo.** Every mockup, once produced, is added under `/design` with PNGs, static HTML and its source.
4. **All defaults are configurable in Admin.** Nothing is hard coded: units (metric), date format (YYYY-MM-DD), time zone, currency, numbering prefixes, media sizes, pick lists and similar defaults are starting values an Admin can change in Settings.
5. **No em dashes.** Not in code comments, UI text, help, docs or commit messages.
6. **Reports use the Minto pyramid.** Lead with the answer, then the supporting points.
7. **Ask when unsure.** If you are less than 95% sure what is wanted, ask a clarifying question before proceeding. Above that, proceed and say what you assumed.
8. **Logical deletes only.** Records are never physically deleted; status changes instead.
9. **Public only means Public.** The website and API read through the single public view, so Private and Restricted data, valuations and contact details never leak.

## Ways of working

- Commit straight to `main` for now (no pull requests). This may change once the project has more contributors.
- Write clear commit messages that say what changed and why.
- **No co-author trailers.** Do not add `Co-Authored-By`, `Claude-Session` or any other Claude co-author or attribution lines to commits (Kevin, 2026-12-03).
- Built together with Kevin as a project; no time estimates.
- Units are metric and the project is based in Sydney, Australia.
