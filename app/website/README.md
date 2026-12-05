# Public website templates (website)

The Astro project that becomes each museum's static public website. Nobody runs it directly in production: when someone presses **Publish website**, the staff app (`collection-mgr/src/lib/server/site.ts`) copies this folder, lays any overrides from `/data/site-templates` over `src/`, writes a snapshot of public data as `site-data.json`, runs `astro build` and indexes the result with Pagefind. See [ADR 0004](../../docs/adr/0004-static-public-website-built-with-astro-on-request.md).

| Folder | What it holds |
| --- | --- |
| `src/pages` | Home, objects, collections, stories, search, about and 404 pages |
| `src/components` | Object browser, filters, cards and paging |
| `src/layouts/Base.astro` | Page frame and branding |
| `astro.config.mjs` | Branding and layout options written in at build time, and the Content Security Policy |
| `src/lib/data.ts` | Reads `site-data.json` and helpers for addresses, Markdown and licences |
| `sample-data.json` | The Hitchhiker sample, used by `npm run dev -w website` |

Rules: the snapshot only ever contains Public records (it is built from the `public_*` views), so templates never filter visibility themselves; raw HTML in text is always shown as text; JSON-LD goes through `jsonForScript` in `src/lib/json-ld.ts`.
