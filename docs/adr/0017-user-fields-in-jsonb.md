# 17. User fields defined in a table, values in jsonb

- **Status:** Accepted
- **Date:** 2026-12-10
- **Decided by:** the Team

## Context

Objects had five fixed custom fields (three text, two date) as columns, labelled in a setting. The Team wants an unlimited number of extra fields, managed by Admins, each with a name, description, data type, website and open API switches, a restricted (Admins only) switch and a place on the page (record type and page section), with a system id for tracking. They must work in the staff app, on the website, in the open API, and in CSV and JSON import and export, and existing values must carry over.

## Decision

- Each field is a row in `user_field`. Its `code` (UF-0001) is a generated column made from the id, so it is unique and never changes. It is the key in JSON files and the open API; CSV columns are headed by the field name and the code also matches.
- Values live in a `user_fields` jsonb column on each record type that can have fields (`object`, `collection_group`, `story`), keyed by code. Adding, renaming or retiring a field never changes the schema. Values are stored as JSON types (text, numbers, `true`), checked by one shared function (`parseUserFieldValue` in `src/lib/user-fields.ts`) used by forms, CSV and JSON imports.
- Page sections are a fixed list per record type in code (`USER_FIELD_SECTIONS`), matching the cards on each record page.
- Public output keeps to [ADR 0007](0007-public-output-reads-only-the-public-views.md): the function `public_user_fields(record, values, channel)` gives each public view a `website_fields` and an `api_fields` column holding only active, not restricted fields switched on for that channel, and the view `public_user_field` gives their names and types.
- Fields are retired, never deleted ([ADR 0006](0006-logical-deletes-enforced-by-the-database.md)); a retired field keeps its values. The data type is fixed once any record holds a value, and the record type is fixed once the field exists.
- Migration 0020 turns each old custom field with a label or a value into a user field (with `legacy_key` naming the old slot, so old CSV headings and JSON `customFields` keys still import) and moves the values.

A separate value table (one row per record and field) was considered. It would allow per field indexes and foreign keys, but every record read, form save, export row and public view would need a join or pivot, and the collection's size (up to 500,000 objects, see the capacity analysis) is served well by one jsonb read per record.

## Consequences

Adding user fields to another record type (loans, contacts, stories) means a `user_fields` column on that table, a value in the `user_field_record` enum and a section list. Searching or filtering by a user field would need a GIN index on `user_fields`; none is added until a feature needs it. Code that reads values must go through the field definitions (to know names, types, restricted and retired), never show the raw jsonb.
