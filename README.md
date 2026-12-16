# Collection Mgr Lite

A free, open source collection manager for small collections: local councils, independent museums, historical societies and private collectors.

Large commercial collection management systems are powerful but complex and costly. Collection Mgr Lite aims to cover the essentials simply and cleanly, so a small team or a single volunteer can record, manage and share a collection without specialist training.

## What it does

- Simple workflows inspired by Spectrum 5.1 procedures: object entry, acquisition and accessioning, location and movement control, cataloguing, object exit, loans in and out, and inventory (stocktake)
- Permanent object numbers, plus accession numbers in the form Year.Acquisition.Item (for example 2026.3.1, with parts 2026.3.1a)
- Object hierarchies and assemblies, and collection groups
- A user defined location hierarchy for display and storage, with every object assigned a location and a full movement history
- Media per object (images, audio and video), with one primary image, automatic image sizes and video poster frames
- Stories (rich text saved as Markdown) and document attachments with PDF preview
- Rights management, including Creative Commons licences
- Public, private and restricted visibility for each object, image, story and attachment
- Valuations recorded against objects, never published
- Barcode and QR code labels on Avery label sheets
- Sortable, filterable tables that remember each person's view
- A static public collections website, built with Astro from published objects, with search, preview and rollback
- An optional read only open API with IIIF manifests and Dublin Core records
- CSV import (with an optional images zip) and CSV export
- Nightly backups, full backup download and restore
- Plain language in-app help on every page

## Technology

- [SvelteKit](https://svelte.dev/docs/kit) application
- [PostgreSQL](https://www.postgresql.org/) database
- [shadcn-svelte](https://www.shadcn-svelte.com/) user interface
- [Better Auth](https://www.better-auth.com/) email one time codes (no passwords)
- [Astro](https://astro.build/) static public website
- Delivered as a single Docker container (app, PostgreSQL and Caddy for automatic HTTPS), for self hosting or a shared server

## Status

**Phases 0, 1 and 2 are built, and Phase 3 is built as far as planned for now.**

- **Phase 0 (Foundations):** the Docker image, database and migrations, passwordless sign in, the first run setup wizard, users and roles, Admin settings (branding, email, features, defaults and numbering), the location tree, the dashboard and the in-app help system.
- **Phase 1 (Core records):** object entry, accessioning, cataloguing, moves and media.
- **Phase 2 (Publish):** the static public website (publish, preview, rollback, search, zip download), stories, attachments with PDF preview, object exit, CSV import and export, video poster frames, and backups and restore.
- **Phase 3 (Extend):** the opt in open API (`/api/v1`, with an OpenAPI description, limits and optional keys), IIIF manifests, Dublin Core records (added 12 December 2026), loans in and out with Contacts, and stocktake (inventory) with offline phone scanning.
- **Added along the way:** hazard flags for objects that need special handling (a warning on the record and a hazard icon on labels, 13 December 2026), barcode and QR code labels, sortable and filterable tables with date range filters, a calendar date picker that follows the Regional date format, weekly reminder emails about waiting objects, and an About page with the licence.
- **Not built yet:** the Admin statistics dashboard is on the backlog; aggregator exports such as Trove are out of scope.

See the [design plan](plans/design-plan-v1.0.md) for the roadmap and the [data model](plans/data-model.md) for the database.

- [Getting started](docs/getting-started.md): a clean install and loading your first data, step by step
- [Install with Docker](docs/install.md): reference for container settings, proxies and recovery
- [Develop locally](docs/development.md)
- [Architecture](ARCHITECTURE.md), [contributing (pull requests, DCO sign-off and code documentation)](CONTRIBUTING.md) and [decision records](docs/adr/README.md)
- [Security policy](SECURITY.md): how to report a security problem privately
- [Objects JSON format](docs/object-json.md) (Export JSON and Import JSON)
- [Dublin Core in the open API](docs/dublin-core.md) (mapping and formats)

## Roadmap

A short view of where the project is heading. The [design plan](plans/design-plan-v1.0.md) has the detail, and ideas are talked through in [Discussions](https://github.com/collection-manager-lite/collection-mgr-lite/discussions/categories/ideas) before they are built.

- **Now:** keeping dependencies current, and opening the project to contributors (Discussions, good first issues, the Code of Conduct and governance).
- **Next:** more offline phone tasks alongside stocktake scanning, such as looking an object up by scanning its label, recording moves and condition checks, and taking photos.
- **Later:** an Admin statistics dashboard.
- **Not planned EVER:** aggregator exports (such as Trove), a paid edition, and anything that keeps a museum's data outside its own server.

Want to help? Look for issues labelled [good first issue](https://github.com/collection-manager-lite/collection-mgr-lite/labels/good%20first%20issue).

## Community

- [Contributing](CONTRIBUTING.md): how to report problems, suggest features and send changes
- [Getting help](SUPPORT.md): where to ask questions ([Discussions](https://github.com/collection-manager-lite/collection-mgr-lite/discussions))
- [Code of Conduct](CODE_OF_CONDUCT.md): how we treat each other
- [Governance](GOVERNANCE.md): who decides and how
- [Security policy](SECURITY.md): how to report a security problem privately

## Did we do something special?

From green tea to dirty chais; we're a weird bunch. A donation to our coffee club is always welcome.

[![Buy me a coffee](https://img.buymeacoffee.com/button-api/?text=Buy%20me%20a%20coffee&emoji=&slug=coact&button_colour=BD5FFF&font_colour=ffffff&font_family=Poppins&outline_colour=000000&coffee_colour=FFDD00)](https://www.buymeacoffee.com/coact)

## Licence

© 2026 The Collection Mgr - Lite Team.

Collection Manager Lite is free software, licensed under the [GNU Affero General Public License v3.0 only](LICENSE) (AGPL-3.0-only). You can use, study, change and share it. If you run a modified version for other people over a network, such as a hosted collections website, you must offer them the source code of your version under the same licence. See [LICENSE](LICENSE) for the full terms.

### Spectrum

Collection Manager Lite's workflows are inspired by Spectrum 5.1, the UK collections management standard. Spectrum is © [Collections Trust](https://collectionstrust.org.uk/spectrum/) and none of its text is reproduced here. Collection Manager Lite is not a Spectrum Compliant system and is not endorsed by or affiliated with Collections Trust.
