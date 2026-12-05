# /app

All the code of Collection Manager Lite, as npm workspaces (run `npm install` here once). The staff app, the public website templates and the shared database package ship together in the Docker image; the product website is a separate package that is hosted on its own.

| Folder | What it is | Read next |
| --- | --- | --- |
| [collection-mgr](collection-mgr/README.md) | SvelteKit staff app, open API and background jobs | [Server modules](collection-mgr/src/lib/server/README.md) |
| [website](website/README.md) | Astro templates for each museum's static public website, built by Publish website | [ADR 0004](../docs/adr/0004-static-public-website-built-with-astro-on-request.md) |
| [packages/db](packages/db/README.md) | Drizzle schema, SQL migrations, public views, grants and the settings registry | [Data model](../plans/data-model.md) |
| [product-site](product-site/README.md) | Astro website about Collection Manager Lite itself (not in the container, not a workspace) | |

Common commands, run here: `npm run dev`, `npm run check`, `npm test`, `npm run lint` and `npm run build`. See [ARCHITECTURE.md](../ARCHITECTURE.md) for how the parts fit together, [CONTRIBUTING.md](../CONTRIBUTING.md) for the rules, and [docs/development.md](../docs/development.md) for setting up a machine.
