# Governance

How Collection Manager Lite is run: who decides, how decisions are made in the open, and how a contributor can take on more. It is deliberately small, because the project is small; it will grow as the community does (the Team, 16 December 2026).

## Vision and scope

Collection Manager Lite is a free, open source collection manager for small museums, councils, historical societies and private collections. Its workflows are inspired by Spectrum 5.1, and it stays much simpler than the large commercial systems. "Simple beats complete" is the test for every idea.

- The [design plan](plans/design-plan-v1.0.md) is the full design, and the [Roadmap in the README](README.md#roadmap) says what is being worked on now, next and later.
- Out of scope for now: aggregator exports (such as Trove), a paid edition, and anything that holds a museum's data outside its own server.

## Roles

The project names roles, not people. Credit in plans, docs and code goes to "the Team" (CLAUDE.md rule 12).

| Role | Who | What they can do |
| --- | --- | --- |
| **Contributor** | Anyone who opens an issue, joins a discussion, improves the docs or sends a pull request | Everything in [CONTRIBUTING.md](CONTRIBUTING.md). No special access needed. |
| **Triager** | A regular contributor invited by the Team | Label, close and tidy issues and discussions; help new contributors. No write access to code. |
| **Maintainer (the Team)** | People invited by the Team | Review and merge pull requests, publish releases, decide on scope, and enforce the [Code of Conduct](CODE_OF_CONDUCT.md). |
| **Organisation owner** | Maintainers who hold admin rights on the GitHub organisation | Repository settings, security advisories and access. |

## How decisions are made

1. **In public by default.** Ideas, bugs and questions are discussed in issues and [Discussions](https://github.com/collection-manager-lite/collection-mgr-lite/discussions). Only security reports and code of conduct reports are private.
2. **Talk first for anything big.** A new feature or a change to how something works starts as a Feature idea issue. The Team agrees the direction before code is written.
3. **Lazy consensus.** If no maintainer objects within a reasonable time, a proposal can go ahead. When maintainers disagree, they talk it through; if they still cannot agree, the maintainers decide together and record why in the issue.
4. **Architectural choices are written down** as an [Architecture Decision Record](docs/adr/README.md).
5. **Saying no is part of the job.** An idea can be good and still not fit "simple beats complete". The Team explains why and, where it can, suggests another way, such as a user field or an export.

## Becoming a triager or maintainer

There is no formal application. The Team invites people who have contributed steadily for a while, reviewed others' work kindly, and shown good judgement about keeping the app simple. A new maintainer starts with triage, then reviews, then merge rights. Anyone who steps back keeps the thanks and can return at any time.

## Response times

The project is run by volunteers. The Team aims to reply to new issues and pull requests within a week, and to security reports within a few days ([SECURITY.md](SECURITY.md)). If something has waited longer, a polite nudge in the same thread is welcome.

## Continuity

The project should never depend on one account. The Team aims to keep at least two organisation owners, each with two-factor sign-in, so the repository, the container image and the domains can still be managed if one person is unavailable. All project data is in the open repository and the public container image under the AGPL, so anyone can carry the work on.

## Changing this document

Changes to governance are proposed as a pull request and stay open for at least a week for comment before a maintainer merges them.
