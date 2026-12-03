---
title: First run setup
summary: The four setup steps when the app is first installed.
section: Getting started
order: 4
---
The first time the app starts, it asks four things.

1. **Setup code.** Printed in the server log when the app first started, so only the person who installed it can finish setup. Run `docker logs collection-mgr` to see it.
2. **Organisation name.** Shown in the header and on your website.
3. **First Admin.** Your name and email. You sign in with this email.
4. **Email.** Your mail server details, so the app can send sign in codes. Send a test email before finishing.

Your IT provider or email host can give you the mail server details: host, port, security type, username and password.

If you cannot set up email yet, you can finish without it and sign in with the recovery command. See [Recovering access](help:recovering-access).

If the app was started with log only email (for trying it out), the Email step says so. Leave the mail server blank and finish; sign in codes then appear in the server log. See [Email settings](help:settings-email).

Everything here can be changed later in Settings.
