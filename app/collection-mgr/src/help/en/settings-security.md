---
title: Sign in security
summary: Limits on sign in codes, pauses after wrong codes, and lifting a pause.
section: Admin guide
order: 41
---
People sign in with a 6 digit code sent to their email. These settings stop anyone from guessing codes or flooding a person's inbox with them. The values at install suit most collections, so you only need this page if someone gets stuck.

## Codes asked for

- **Codes for one email:** how many codes one email address can ask for in each counting period. 5 at install.
- **Codes for one device address:** how many codes can be asked for from one internet address, across every email. If many staff sign in from one office connection at the start of the day, raise this. 20 at install.
- **Counting period:** how long the counts last, in minutes. 15 at install.

When a limit is reached, the sign in page says how long to wait. The limits apply to any address typed, whether or not it belongs to a user, so they never show who has an account.

## Wrong codes

Each code works once, lasts 10 minutes and stops working after 5 wrong tries. On top of that:

- **Wrong codes before a pause:** after this many wrong codes in a row for one email, signing in with that email is paused. 10 at install. A right code resets the count.
- **Pause length:** how long the pause lasts, in minutes. 60 at install.
- **Wrong setup codes before a pause:** only matters before a new installation is set up. After this many wrong setup codes, the setup wizard waits a minute. 5 at install.

## Lifting a pause

**Paused email addresses** lists every address that is paused right now. If a colleague mistyped their code too often, press **Lift pause** and they can sign in again straight away. Pauses and lifted pauses are written to the audit log.

If you are the one locked out and you are the only Admin, see [Recovering access](help:recovering-access).
