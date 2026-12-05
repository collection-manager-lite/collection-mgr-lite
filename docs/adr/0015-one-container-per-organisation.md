# 15. One container per organisation

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decided by:** the Team

## Context

A council or service provider may want to host several collections on one server. Building tenancy into the app would touch every query and raise the risk of one collection seeing another's data.

## Decision

Each installation serves one organisation. Shared hosting runs one container per collection behind a reverse proxy such as Caddy or Traefik.

## Consequences

- The code has no tenant columns or tenant checks.
- Each collection's data, backups and upgrades are separate.
- A host pays a little more memory per collection in exchange for simpler, safer code.
