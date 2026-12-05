# 2. One Docker container with PostgreSQL and Caddy inside

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decided by:** the Team

## Context

Small museums, councils and private collectors rarely have IT staff. A system made of several services (app, database, web server, queue) is hard for them to install, upgrade and back up.

## Decision

Ship one Docker image that runs the SvelteKit server, PostgreSQL 16 and Caddy (automatic HTTPS) together, started by `docker/entrypoint.sh`. All state lives in one `/data` volume (`db`, `media`, `site`, `site-templates`, `backups`, `secrets`, `caddy`). An external `DATABASE_URL` stays an advanced option, and Caddy's HTTPS can be switched off behind an existing proxy.

## Consequences

- Install is one command and a backup is one folder.
- The entrypoint script carries real responsibility (secrets, restore, migrations, setup code) and must be tested with the image in CI.
- The bundled database sizes its memory from the container limit at start, because it is needed before the app and its Settings exist.
- Shared hosting runs one container per organisation (see [ADR 0015](0015-one-container-per-organisation.md)).
