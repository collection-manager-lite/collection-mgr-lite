# 7. Public output reads only the public views

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decided by:** the Team

## Context

Objects, media, stories and attachments each carry Public, Private or Restricted visibility, and records hold valuations and contact details that must never be published. Filtering in many places would eventually leak something.

## Decision

The website builder and the open API read only the `public_*` database views (`public_object`, `public_media`, `public_collection_group`, `public_location`, `public_story`, `public_attachment`), which apply every visibility rule in one place. They never read base tables.

## Consequences

- A new public field is added to the view first, in a migration, and `plans/data-model.md` is updated in the same commit.
- Valuations, contacts and Private or Restricted records cannot reach the website or the API by mistake in application code.
- Borrowed objects show while their loan is In, through the same views.
