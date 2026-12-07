# 16. Demo mode for a public demo server

- **Status:** Accepted
- **Date:** 2026-12-07
- **Decided by:** the Team

## Context

The Team wants a public demo of the staff app at collection-mgr-demo.dat3.app, loaded with the sample data, so people can try it before installing. Sign in is by emailed code only ([ADR 0005](0005-passwordless-sign-in-with-emailed-one-time-codes.md)), so a visitor without an account cannot get in, and a server that strangers can use must not become a way to send email, lock the owner out or fill the disk.

## Decision

A container setting, `DEMO_MODE=1` with `DEMO_USER_EMAIL`, turns on demo mode (`app/collection-mgr/src/lib/server/demo.ts`):

- The sign in page shows **Try the demo**. The server issues a sign in code for the demo account and uses it at once, so the normal session path (and its active user check) is kept and no email is sent. It shares the per address limits in `sign-in-limits.ts`.
- `sendMail` sends nothing at all while demo mode is on.
- Settings, Backups is closed; Settings, Email, Users and Sign in security are read only (`demoBlocks`, checked in the guard in `hooks.server.ts`).
- Every staff page shows a banner, and the help topic `demo` explains the demo.
- Upload size is limited with the existing `BODY_SIZE_LIMIT`.

Resetting the data is not in the app: `deploy/demo/reset-demo.sh` stops the container and copies a saved starting data folder back each night. The owner signs in as an Admin with `cml-recover`, which needs no email.

## Consequences

Normal installs are unchanged: demo mode is off unless both settings are given. Any new feature that sends email goes through `sendMail` and so stays silent on a demo. A new settings page that could take over the server or the demo account (for example one that manages users or secrets) must be added to `DEMO_CLOSED` or `DEMO_READ_ONLY`. Everyone on the demo shares one account, so the nightly reset is what keeps the demo tidy.
