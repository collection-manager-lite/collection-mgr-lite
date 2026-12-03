---
title: Email settings
summary: The mail server used for sign in codes and invitations.
section: Admin guide
order: 50
---
The app sends sign in codes and invitations through your organisation's mail server (SMTP). If email stops working, nobody can sign in, so send a test after every change.

## The settings

- **Mail server (SMTP host)**, for example smtp.office365.com or smtp.gmail.com.
- **Port and security:** usually 587 with STARTTLS, or 465 with SSL/TLS.
- **Username and password** for the mailbox that sends the emails. The password is stored encrypted and never shown again; leave it blank to keep the saved one.
- **From name and address:** who the emails appear to come from.

**Send test email** uses the details on screen, so you can check them before saving.

## Log only email (for trying it out)

When the app is started with `EMAIL_DEV_LOG=1` and no mail server is saved, nothing is sent. Each email, including sign in codes, is written to the server log instead, and this page says so. Whoever runs the server can read the codes with:

```
docker compose logs -f collection-mgr | grep -A3 "email:dev"
```

This is meant for testing on your own computer. As soon as a mail server is saved here, real email is sent again.

If you get locked out, see [Recovering access](help:recovering-access).
