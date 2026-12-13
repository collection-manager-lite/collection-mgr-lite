<!--
Thank you for contributing. Please fill in each section; delete any that do not apply.
Security problems: do not use a pull request, see SECURITY.md.
-->

## What this changes

<!-- One or two sentences in plain words. Link the issue it fixes, for example "Fixes #12". -->

## Why

<!-- The problem it solves for museum staff, volunteers or developers. -->

## How to try it

<!-- Steps a reviewer can follow in the staff app or on the public website. Screenshots help for UI changes. -->

## Checklist

- [ ] Every commit is signed off (`git commit -s`, see CONTRIBUTING.md, Developer Certificate of Origin)
- [ ] `npm run lint`, `npm run check` and `npm test` pass in `/app`
- [ ] Tests added or updated for the change
- [ ] Help updated: help topic, empty state text and field hints (or not a user facing change)
- [ ] `plans/data-model.md` updated in this pull request (or no schema change)
- [ ] `plans/design-plan-v1.0.md` updated (or no design change)
- [ ] `docs/getting-started.md` and `docs/install.md` updated (or no install, setup or import change)
- [ ] New defaults are Admin settings, not hard coded
- [ ] Code documentation: module headers, TSDoc on exports, and an ADR if an architectural choice changed
- [ ] No em dashes; Spectrum is described as "inspiration", with no copied Spectrum text
- [ ] New dependencies are compatible with AGPL-3.0-only

No changelog entry is needed: the Team writes it when the next release is tagged.
