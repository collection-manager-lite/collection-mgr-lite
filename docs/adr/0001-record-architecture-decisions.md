# 1. Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-12-05
- **Decided by:** the Team

## Context

The project is built by a growing team, and many choices were made in conversation and recorded only in the decision log of the design plan. New developers need to know why the code looks the way it does before they change it.

## Decision

Record each significant architecture decision as a short Markdown file in `docs/adr/`, numbered in order, using [the template](template.md). A decision that is replaced is marked Superseded and links to the one that replaces it; old records are never deleted. The design plan stays the source for product scope, and ADRs explain the technical choices behind it.

## Consequences

- Anyone can find the reason for a big choice without reading the whole plan.
- A pull request or commit that changes one of these choices adds a new ADR in the same commit.
- The records written on 5 December 2026 describe decisions already in force; their dates are when the Team made the decision, taken from the design plan.
