# 14. Help ships with the feature

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decided by:** the Team

## Context

The people using the app are often volunteers with no training. Help that falls behind the app is worse than no help.

## Decision

Every page declares a help topic, and every topic is a Markdown file in `app/collection-mgr/src/help/en`. `scripts/check-help.ts` runs before every build and fails on a missing topic, an orphaned topic or a missing screenshot. Each user facing change updates its help, empty state text and field hints in the same commit.

## Consequences

- Help is always current with the code that ships.
- Adding a page without help breaks the build, which is intended.
