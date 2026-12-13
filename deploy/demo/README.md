# Public demo server

Everything needed to run the public demo of Collection Manager Lite at `https://collection-mgr-demo.dat3.app` on a Linux server that already runs Docker and nginx. nginx handles HTTPS and passes requests to the container on `127.0.0.1:8080`. Visitors sign in with **Try the demo** (demo mode, [ADR 0016](../../docs/adr/0016-demo-mode-for-a-public-demo-server.md)), and the data goes back to a saved starting copy every night.

| File | What it is |
| --- | --- |
| `docker-compose.yml` | The container: published image, plain HTTP behind nginx, demo mode on, 50 MB upload limit |
| `nginx.conf` | The nginx server block; certbot adds HTTPS to it |
| `save-golden.sh` | Saves the demo as it is now as the starting copy (`golden/`) |
| `reset-demo.sh` | Puts the demo back to the starting copy; run nightly from cron |

## What demo mode does

- The sign in page shows **Try the demo**, which signs the visitor in as the user named in `DEMO_USER_EMAIL` (add that user with the User role). No email is sent and nobody sees a code.
- The app sends no email at all: not sign in codes, invitations, reminders or roster notices.
- Settings, Backups is closed. Settings, Email, Users and Sign in security can be looked at but not changed, so the demo account cannot be removed or changed.
- Every staff page shows a banner saying the data resets every night.

The owner signs in as an Admin with `cml-recover` (below), which prints a one time code and needs no email.

## Setting it up

You need: the DNS name pointing at the server, nginx, certbot (`apt install certbot python3-certbot-nginx`), rsync, and a GitHub personal access token (classic) with only the `read:packages` scope while the image is private.

1. **Sign in to the image registry** (skip once the package is public):

   ```
   docker login ghcr.io -u YOUR_GITHUB_USERNAME
   ```

   Paste the token as the password.

2. **Copy this folder to the server**, for example to `/opt/collection-mgr-demo`. From a computer with the repository:

   ```
   scp -r deploy/demo root@SERVER:/opt/collection-mgr-demo
   ```

3. **Start the container** on the server:

   ```
   cd /opt/collection-mgr-demo
   docker compose up -d
   docker compose logs | grep "setup code"
   ```

4. **Set up nginx and HTTPS:**

   ```
   cp nginx.conf /etc/nginx/sites-available/collection-mgr-demo
   ln -s /etc/nginx/sites-available/collection-mgr-demo /etc/nginx/sites-enabled/
   nginx -t && systemctl reload nginx
   certbot --nginx -d collection-mgr-demo.dat3.app
   ```

5. **Finish the setup wizard** at `https://collection-mgr-demo.dat3.app` with the setup code. Use your own email as the first Admin. Skip the email step (the demo never sends email).

6. **Sign in as Admin** with a code printed on the server:

   ```
   docker exec -it collection-mgr-demo cml-recover your.email@example.org
   ```

7. **Load the sample data.** On the server:

   ```
   docker exec collection-mgr-demo cml-seed hitchhiker
   ```

   Then in the browser, **Objects**, **Import**, **Import JSON** with `app/collection-mgr/seed/sci-fi/sci-fi-objects.json`, and **Stories**, **Import stories** with `sci-fi-stories.json` from the same folder.

   Then give every sample object a picture and restart so the image sizes are made:

   ```
   docker exec collection-mgr-demo cml-seed-images
   docker compose restart
   ```

8. **Add the demo account:** **Settings**, **Users**, add a user with the email in `DEMO_USER_EMAIL` (`demo@dat3.app`), name "Demo Visitor", role **User**. No invitation is sent.

9. **Optional:** set Branding, switch on the public website (Settings, Website) and press **Publish website**, switch on the open API.

10. **Check the demo:** sign out, then press **Try the demo**.

11. **Save the starting copy:**

    ```
    /opt/collection-mgr-demo/save-golden.sh
    ```

12. **Reset every night** at 17:00 UTC (3 or 4 AM in Sydney):

    ```
    echo '0 17 * * * root /opt/collection-mgr-demo/reset-demo.sh >> /var/log/collection-mgr-demo-reset.log 2>&1' > /etc/cron.d/collection-mgr-demo
    ```

## Changing the starting data or upgrading

Make changes as Admin, or change the image tag in `docker-compose.yml` and run `docker compose pull && docker compose up -d`. Then run `save-golden.sh` again, otherwise the next reset puts the old data back.
