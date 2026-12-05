# 5. Passwordless sign in with emailed one time codes

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decided by:** the Team

## Context

Passwords are a support burden for small teams and a security risk when reused. The app must not depend on an outside identity provider.

## Decision

Use Better Auth with its Email OTP plugin only: a person enters their email and types the 6 digit code sent to them. Only people an Admin has added can sign in. SMTP settings are captured in the first run wizard and kept in Settings, Email, with the password encrypted at rest. The library's own web endpoints are closed; the app signs people in on the server only (`src/lib/server/auth-paths.ts`). A recovery command in the container prints a one time Admin code if email breaks.

## Consequences

- Sign in depends on working email, so the setup wizard sends a test email before finishing.
- Rate limits and pauses live in Settings, Sign in security (`sign-in-limits.ts`), added after the security review.
- No other sign in method is supported for now.
