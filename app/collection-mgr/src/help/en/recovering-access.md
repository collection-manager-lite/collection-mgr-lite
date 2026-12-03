---
title: Recovering access
summary: What to do if email stops working and nobody can sign in.
section: Admin guide
order: 90
standalone: true
---
Sign in codes are sent by email. If email stops working, nobody can receive a code. Whoever runs the server can print a one time code instead.

## Print a sign in code

On the server, run:

```
docker exec -it collection-mgr cml-recover your.email@example.org
```

Replace `collection-mgr` with your container's name if it is different. The command prints a 6 digit code.

Then on the sign in page:

1. Enter your email address.
2. Choose **I already have a code**.
3. Enter the printed code. It works once and expires after a few minutes.

Do not press "Email me a code" after printing a code: asking for a new code replaces the printed one.

## If no Admin can sign in

Add `--make-admin` to make that person an active Admin first:

```
docker exec -it collection-mgr cml-recover your.email@example.org --make-admin
```

The change is recorded in the change history. Once you are in, fix the mail settings in [Settings, Email](help:settings-email).
