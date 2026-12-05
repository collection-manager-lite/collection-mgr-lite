# 9. Background jobs in PostgreSQL with pg-boss

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decided by:** the Team

## Context

Image sizes, PDF previews, CSV imports and website builds are too slow to run inside a web request, but a separate queue service such as Redis would add another moving part to the container.

## Decision

Use pg-boss, which keeps its queue in the `pgboss` schema of the same database, with workers running inside the Node process (`src/lib/server/jobs.ts`). Each module registers its own handler at start up.

## Consequences

- No extra service to install or back up.
- If the queue cannot start, uploads still work and pending sizes are picked up by a sweep at the next start.
- Work is limited by Settings (for example images made at the same time) so a small server is not overloaded.
