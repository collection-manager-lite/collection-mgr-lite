# 12. Offline first stocktake scanning

- **Status:** Accepted
- **Date:** 2026-12-04
- **Decided by:** the Team

## Context

Stores and basements often have no phone signal, yet stocktake is done by walking the shelves with a phone.

## Decision

The stocktake scan page works offline: a service worker (`src/service-worker.ts`) keeps the page, and scans are stored on the phone (`src/lib/stocktake-offline.ts`) in a per user outbox that syncs to `/admin/stocktake/[id]/sync` when a connection returns. The server accepts resends and late scans safely, and Finish warns about phones that have not checked in.

## Consequences

- The rest of the installed app still needs a connection; only the scan page is offline.
- Sync rules are covered by database tests (`tests/stocktake-sync.db.test.ts`) and an offline browser test.
- Offline review gaps were fixed on 5 December 2026; new offline functions should reuse the same outbox.
