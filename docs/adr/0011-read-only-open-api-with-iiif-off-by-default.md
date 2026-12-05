# 11. Read only open API with IIIF, off by default

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decided by:** the Team

## Context

Some collections want to share data with researchers, aggregators and IIIF viewers, but most will not, and an always on API is a risk they did not choose.

## Decision

Serve a read only REST API under `/api/v1`, live from the staff app through the public views, switched off at install. It publishes an OpenAPI description, limits requests per minute, and accepts optional hashed keys in the `X-API-Key` header only. IIIF Presentation 3.0 manifests and a collection are served under `/api/v1/iiif`, using static Large images with no image server.

## Consequences

- The API never looks up a staff session, so a staff cookie cannot widen what it returns.
- Totals are cached briefly to protect the database under load.
- Aggregator feeds such as Trove are out of scope (the Team, 4 December 2026).
