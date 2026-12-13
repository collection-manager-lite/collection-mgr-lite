# Architecture Decision Records

These records explain the big technical choices behind Collection Manager Lite: what the situation was, what the Team decided and what follows from it. Read them before changing anything they cover.

To record a new decision, copy [template.md](template.md) to the next number, fill it in, add it to the table below and commit it with the change it describes. To change a decision, write a new record and mark the old one Superseded with a link to the new one. Records are never deleted.

The product scope and the full decision log are in the [design plan](../../plans/design-plan-v1.0.md).

| No. | Decision | Status | Date |
| --- | --- | --- | --- |
| [1](0001-record-architecture-decisions.md) | Record architecture decisions | Accepted | 2026-12-05 |
| [2](0002-one-docker-container-with-postgresql-and-caddy-inside.md) | One Docker container with PostgreSQL and Caddy inside | Accepted | 2026-12-03 |
| [3](0003-sveltekit-staff-app-with-drizzle-and-shadcn-svelte.md) | SvelteKit staff app with Drizzle and shadcn-svelte | Accepted | 2026-12-03 |
| [4](0004-static-public-website-built-with-astro-on-request.md) | Static public website built with Astro on request | Accepted | 2026-12-03 |
| [5](0005-passwordless-sign-in-with-emailed-one-time-codes.md) | Passwordless sign in with emailed one time codes | Accepted | 2026-12-03 |
| [6](0006-logical-deletes-enforced-by-the-database.md) | Logical deletes enforced by the database | Accepted | 2026-12-03 |
| [7](0007-public-output-reads-only-the-public-views.md) | Public output reads only the public views | Accepted | 2026-12-03 |
| [8](0008-media-files-on-disk-not-in-the-database.md) | Media files on disk, not in the database | Accepted | 2026-12-03 |
| [9](0009-background-jobs-in-postgresql-with-pg-boss.md) | Background jobs in PostgreSQL with pg-boss | Accepted | 2026-12-03 |
| [10](0010-every-default-lives-in-the-settings-registry.md) | Every default lives in the settings registry | Accepted | 2026-12-03 |
| [11](0011-read-only-open-api-with-iiif-off-by-default.md) | Read only open API with IIIF, off by default | Accepted | 2026-12-03 |
| [12](0012-offline-first-stocktake-scanning.md) | Offline first stocktake scanning | Accepted | 2026-12-04 |
| [13](0013-agpl-3-0-only-licence.md) | AGPL-3.0-only licence | Accepted | 2026-12-03 |
| [14](0014-help-ships-with-the-feature.md) | Help ships with the feature | Accepted | 2026-12-03 |
| [15](0015-one-container-per-organisation.md) | One container per organisation | Accepted | 2026-12-03 |
| [16](0016-demo-mode-for-a-public-demo-server.md) | Demo mode for a public demo server | Accepted | 2026-12-07 |
| [17](0017-user-fields-in-jsonb.md) | User fields defined in a table, values in jsonb | Accepted | 2026-12-10 |
| [18](0018-imports-from-other-systems-translate-to-objects-json.md) | Imports from other systems translate to objects JSON | Accepted | 2026-12-11 |
| [19](0019-dublin-core-in-the-open-api.md) | Dublin Core in the open API | Accepted | 2026-12-12 |
| [20](0020-seeds-that-use-new-enum-values-run-after-migrations.md) | Seeds that use new enum values run after migrations | Accepted | 2026-12-13 |
