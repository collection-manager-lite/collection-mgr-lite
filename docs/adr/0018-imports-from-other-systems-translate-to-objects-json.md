# 18. Imports from other systems translate to objects JSON

- **Status:** Accepted
- **Date:** 2026-12-11
- **Decided by:** the Team

## Context

Small museums often start in another system. The first one we import from is eHive (Vernon Systems), which many small Australian and New Zealand museums use. eHive's API returns only public fields of public records, so a full move needs the account owner's CSV report (Detail view), whose headings eHive does not publish. A museum may also run both systems for a while and import again. The JSON import already gives a dry run, matching by object or accession number, an upsert in one transaction, Undo, the location rule (codes only, never created) and user fields by code.

## Decision

An importer for another system is a translator: it turns that system's export into version 1 objects JSON records and hands them to `planImport` and `applyPlan` in `src/lib/server/import-json.ts`. It does not write objects itself. For eHive (`src/lib/ehive.ts`, pure, and `src/lib/server/import-ehive.ts`):

- An Admin maps every report column to the import field layout (our fields, stories, staff notes, an existing user field or a new one) and every eHive location to a location code. Columns are recognised by eHive label or Field ID; the last saved mapping is offered again.
- New user fields are created when the mapping is saved, so the dry run checks values against them. Undo does not remove them.
- Objects are found again by an "eHive record id" user field, then by accession number. On a re-run eHive wins for mapped fields by default (the Team, 11 December 2026), or only empty fields are filled. Visibility is set on the first import only.
- Images are a separate step after the import, from a zip matched by accession number or eHive record id, skipping images already on the object, with the record's rights statement. Undo of that step retires the media it added.
- The batch is an `import_batch` with mode `ehive`; its choices live in `mapping`. No new tables.

## Consequences

- Every rule of the JSON import applies to eHive without being written twice, and fixes to the JSON import reach eHive too.
- The eHive columns are a best guess until a real Detail report is checked; the mapping step lets an Admin correct any column without a code change.
- Fetching images through the eHive API (public records only) is not built; zip is the only image source for now.
- A future importer (another system) follows the same shape: a pure converter, a server module for matching and saved choices, and the JSON import underneath.
