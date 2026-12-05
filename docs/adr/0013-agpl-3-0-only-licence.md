# 13. AGPL-3.0-only licence

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decided by:** the Team

## Context

The software should stay free for the small organisations it serves, including when someone runs a modified version as a hosted service for others.

## Decision

License all code under AGPL-3.0-only with the notice "© 2026 The Collection Mgr - Lite Team". Every `package.json` declares `"license": "AGPL-3.0-only"`, and new dependencies must be compatible (no proprietary or GPL-2.0-only code).

## Consequences

- Hosts who modify the app must offer their source to their users.
- Dependency choices are checked for licence compatibility before they are added.
- The notice was changed to the Team name on 5 December 2026.
