# 20. Seeds that use new enum values run after migrations

- **Status:** Accepted
- **Date:** 2026-12-13
- **Decided by:** the Team

## Context

Starting pick list values have always been seeded inside migrations (for example `0001_seed_defaults`). Hazard types (object handling, 13 December 2026) are a new pick list, so migration `0021_hazards` adds the value `hazard` to the `lookup_list` enum. Postgres refuses to use an enum value in the same transaction that added it, and drizzle's migrator applies every pending migration in one transaction, so the seed cannot live in that migration or in a later one: on a fresh install they would all run together and fail.

## Decision

Seeds that need a newly added enum value live in `app/packages/db/sql/` and are listed in `SEEDS_AFTER_MIGRATIONS` in `app/packages/db/src/migrate.ts`, which runs them after the migrations commit and before the grants. The first is `seed-hazard-types.sql`. Each must be safe to run on every start: the hazard seed only inserts when the list has no hazard types at all, which works because pick list items are retired, never deleted (ADR 0006).

## Consequences

- An Admin's changes to a seeded list are never overwritten, and a fresh install and an upgrade get the same starting list.
- A seed that has to change later needs its own guard (it cannot rely on "list is empty"), or a normal migration once the enum value is committed.
- Seeds that only use existing enum values stay in migrations as before.
