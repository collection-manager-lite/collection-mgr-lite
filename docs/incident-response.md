# Security incident response

A short, calm plan for when a security problem is reported or found. It keeps museums' data safe and makes sure nothing is forgotten under pressure (the Team, 16 December 2026). The public policy is [SECURITY.md](../SECURITY.md).

## Roles

- **Lead:** the maintainer who picks up the report. They own it until it is closed and keep the reporter informed.
- **Second pair of eyes:** another maintainer reviews the fix and the advisory before release. If no one else is available within a few days, the lead goes ahead and records that in the advisory.

## Steps

1. **Acknowledge (within a few days).** Reply to the private report in the GitHub security advisory, thank the reporter and say what happens next. Never move the discussion to a public issue.
2. **Assess.** Reproduce it on a local install or a fresh container, never on a museum's live system. Rate it with the CVSS calculator in the advisory form: what can an attacker do, and what do they need first (nothing, a User account, an Admin account)?
3. **Contain.** If it is being exploited, or the public demo is affected, switch the affected feature off on the demo (the open API and website are already off by default) and, if needed, take the demo down until the fix ships.
4. **Fix in private.** Use the advisory's **temporary private fork** for the fix, with a test that fails before the fix. CI does not run in the private fork, so run `npm run lint`, `npm run check` and `npm test` locally.
5. **Release.** Merge the fix to `main`, tag a patch release (`vX.Y.Z`), and add a changelog entry that tells museums to upgrade without giving attack details. Check the new image is published.
6. **Disclose.** Request a CVE from the advisory if the problem is Medium or higher, credit the reporter (unless they would rather not be), and publish the advisory once the release image is available. The agreed disclosure date wins if it is later.
7. **Tell people.** Post in Discussions (Announcements) with the advisory link and the upgrade steps, and upgrade the public demo.
8. **Learn.** Add the finding and the fix to [SECURITY-REVIEW.md](SECURITY-REVIEW.md), and add a test, lint rule or CI check that would catch the same kind of problem next time.

## If a secret leaks

If a token, key or password reaches the repository, an issue or a log: revoke or rotate it first, then remove it. Removing it from git history does not make it safe, because clones and caches keep it.
