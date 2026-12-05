# 6. Logical deletes enforced by the database

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decided by:** the Team

## Context

Collection records are evidence of ownership and provenance. Losing one by accident, or to a bug, can be serious and is hard to notice.

## Decision

Never physically delete collection records. Records change status (for example Deleted, Exited or an `active` flag) and Admins can restore them. The app connects to PostgreSQL as a role with no DELETE permission on collection tables (`app/packages/db/sql/grants.sql`), and CI checks that the role cannot delete.

## Consequences

- Code that tries to delete fails loudly instead of losing data.
- Every list must filter by status, and unique numbers (such as accession numbers) are freed by status changes, not by removing rows.
- Every create, edit and status change also writes an `audit_log` row.
