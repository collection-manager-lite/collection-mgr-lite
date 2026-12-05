# 10. Every default lives in the settings registry

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decided by:** the Team

## Context

Collections differ in units, date formats, numbering, currency, pick lists and much more. Hard coded defaults would force code changes for each organisation.

## Decision

Register every default an Admin might change in `app/packages/db/src/settings.ts`, read it on the server with `getSetting(group)` and save it with `saveSetting(group, patch, userId)`, which also writes the change history. Only secrets and addresses come from environment variables.

## Consequences

- Australian starting values (metric, YYYY-MM-DD, Sydney time zone, AUD) are just that: starting values.
- A new feature with a default adds it to the registry and to a Settings page, with help.
- Pages never contain literal defaults.
