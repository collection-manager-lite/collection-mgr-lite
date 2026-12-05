# Tests

Vitest tests for the staff app. `npm test` (from `/app`) runs everything that needs no outside service, mostly pure functions in `src/lib` and `src/lib/server`.

| Kind | Files | Needs |
| --- | --- | --- |
| Unit | `*.test.ts` | Nothing |
| Database | `*.db.test.ts` | `TEST_DATABASE_URL` pointing at a migrated database (skipped otherwise) |
| Browser | `*.e2e.test.ts` | A built app and Chromium through Playwright (`npm run e2e:offline -w collection-mgr`) |

Name each `describe` and `it` as a plain sentence about the behaviour, so a failure reads as the rule that broke. Put shared fixtures beside the test that uses them. See [docs/development.md](../../../docs/development.md), Checks, for the exact commands.

Known gap: there are no route level tests per role yet (docs/SECURITY-REVIEW.md, Technical debt 1).
