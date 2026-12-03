# Collection Mgr Lite

A free, open source collection manager for small collections: local councils, independent museums, historical societies and private collectors.

Large commercial collection management systems are powerful but complex and costly. Collection Mgr Lite aims to cover the essentials simply and cleanly, so a small team or a single volunteer can record, manage and share a collection without specialist training.

## What it will do

- Simplified Spectrum primary procedures: acquisition, onboarding and object management
- Permanent object numbers, plus accession numbers in the form Year.Acquisition.Item (for example 2026.3.1, with parts 2026.3.1a)
- Object hierarchies and assemblies
- A user defined location hierarchy for display and storage, with every object assigned a location
- Media per object, with one primary item and automatic thumbnails and derivatives
- Rights management, including Creative Commons licences
- Public, private and restricted visibility for each object
- Valuations recorded against objects
- A static public collections website, built with Astro from published objects
- An optional open API
- CSV import

## Technology

- [SvelteKit](https://svelte.dev/docs/kit) application
- [PostgreSQL](https://www.postgresql.org/) database
- [shadcn-svelte](https://www.shadcn-svelte.com/) user interface
- [Better Auth](https://www.better-auth.com/) email one time codes (no passwords)
- [Astro](https://astro.build/) static public website
- Delivered as a single Docker container (app, PostgreSQL and Caddy for automatic HTTPS), for self hosting or a shared server

## Status

**Phases 0, 1 and 2 are built, and Phase 3 has started.** Phase 2 (Publish) brought the static public website (Publish, preview, rollback, search, zip download), stories, attachments with PDF preview, object exit, CSV import (with an optional images zip) and export, video poster frames, and backups and restore. Phase 3 so far adds the opt in open API (`/api/v1`, with an OpenAPI description, limits and optional keys) and IIIF manifests. Stocktake, loans, the Admin dashboard and aggregator exports are deferred.

Phase 0 (Foundations) It includes the Docker image, database and migrations, passwordless sign in, the first run setup wizard, users and roles, Admin settings (branding, email, features, defaults and numbering), the location tree, the dashboard and the in-app help system. Phase 1 added object records, accessioning, moves and media. See the [design plan](plans/design-plan-v1.0.md) for the roadmap and the [data model](plans/data-model.md) for the database.

- [Install with Docker](docs/install.md)
- [Develop locally](docs/development.md)

## Licence

© 2026 Kevin Read and contributors.

Collection Manager Lite is free software, licensed under the [GNU Affero General Public License v3.0 only](LICENSE) (AGPL-3.0-only). You can use, study, change and share it. If you run a modified version for other people over a network, such as a hosted collections website, you must offer them the source code of your version under the same licence. See [LICENSE](LICENSE) for the full terms.
