# Installing Collection Manager Lite

Collection Manager Lite runs as one Docker container that holds the app, its PostgreSQL database and a web server with automatic HTTPS. Everything it stores lives in one `data` folder, so backing up means copying that folder.

New here? [Getting started](getting-started.md) walks through a clean install, the setup wizard and loading your first data in order. This page is the reference for container settings and less common setups.

## What you need

- A computer or server with [Docker](https://docs.docker.com/get-docker/) and Docker Compose.
- For a public address: a domain name (for example `collection.example.org`) pointing at the server, with ports 80 and 443 open.
- Mail server (SMTP) details, so the app can email sign in codes. Your IT provider or email host can give you these.

## Install

1. Get the code and go into its folder:

   ```
   git clone https://github.com/collection-manager-lite/collection-mgr-lite.git
   cd collection-mgr-lite
   ```

2. Open `docker-compose.yml` and set `SITE_ADDRESS`:
   - your domain, for example `collection.example.org`, for automatic HTTPS, or
   - leave it as `:80` to try it on your own computer or local network.

3. Start it:

   ```
   docker compose up -d --build
   ```

4. Find the setup code in the log:

   ```
   docker compose logs collection-mgr | grep "setup code"
   ```

5. Open the address in your browser (for example `http://localhost` when trying it locally). The setup wizard asks for the setup code, your organisation name, your name and email (you become the first Admin) and your mail server details, then sends a test email.

6. Sign in with your email address. The app emails you a 6 digit code each time; there are no passwords.

## The data folder

Everything is kept in `./data` next to `docker-compose.yml`:

| Folder | What it holds | Back it up? |
| --- | --- | --- |
| `data/db` | The PostgreSQL database | Yes |
| `data/media` | Uploaded files and logos | Yes |
| `data/secrets` | Keys generated on first start (sign in sessions, encrypted mail password) | Yes |
| `data/backups` | Nightly database backups, backups made from Settings, Backups, and the automatic backup taken before each upgrade or restore | Copy elsewhere |
| `data/site-templates` | Optional overrides for the website templates | Yes, if you use them |
| `data/site` | The generated public website | No, it can be rebuilt |
| `data/caddy` | HTTPS certificates | No, they are fetched again |

The app backs up the database every night into `data/backups` (Settings, Backups). For a complete copy, an Admin chooses **Download full backup** there; keep it away from the server. You can also stop the container (`docker compose stop`), copy the whole `data` folder, then start it again.

To restore, choose **Restore** beside a backup in Settings, Backups. For a large file, copy it into `data/backups` and run:

```
docker exec collection-mgr cml-restore backup-2026-12-03-010000.zip
docker compose restart
```

## Upgrading

```
git pull
docker compose up -d --build
```

### Using the published image instead of building

Each release is also published as a ready built image for amd64 and arm64 at `ghcr.io/collection-manager-lite/collection-mgr-lite`, so you can skip the build. In `docker-compose.yml`, set the image and remove the `build: .` line:

```
    image: ghcr.io/collection-manager-lite/collection-mgr-lite:1.2.3
```

Use a version number such as `1.2.3` rather than `latest`, so upgrades happen only when you choose. To upgrade, change the number and run:

```
docker compose pull
docker compose up -d
```

On start the app backs up the database to `data/backups`, then updates the database. It refuses to start an older version against data from a newer one.

## Locked out?

If email stops working and nobody can sign in, print a one time sign in code from the server:

```
docker exec -it collection-mgr cml-recover your.email@example.org
```

On the sign in page enter your email, choose **I already have a code**, and enter the printed code. Add `--make-admin` to make that person an active Admin as well. Then fix the mail settings in Settings, Email.

## Sample data for testing

To try the app with some objects already in it, load the Hitchhiker's Guide sample set after you have signed in once:

```
docker exec -it collection-mgr cml-seed hitchhiker
```

It adds five locations and 24 objects. Running it twice is safe. See `app/collection-mgr/seed/README.md` for what it loads. Do not load sample data into a live collection.

For a larger test of Import JSON, import `app/collection-mgr/seed/sci-fi/sci-fi-objects.json` (2,000 objects, needs the hitchhiker locations) from **Objects**, **Import**, **Import JSON**. Then import `app/collection-mgr/seed/sci-fi/sci-fi-stories.json` (250 more stories for those objects) from **Stories**, **Import stories**.

To give the sample objects pictures, run `docker exec collection-mgr cml-seed-images`, then `docker compose restart` so the image sizes are made. Some Sci-Fi objects get openly licensed stand in pictures from Wikimedia Commons (needs internet access); the rest get drawn ones. See `app/collection-mgr/seed/README.md`.

## Settings you can pass to the container

Only addresses, secrets and database memory are set this way, because they are needed before the app starts. Everything else is configured by an Admin in the app's Settings.

| Variable | Default | Purpose |
| --- | --- | --- |
| `SITE_ADDRESS` | `:80` | Your domain for automatic HTTPS, or `:80` for plain HTTP behind another proxy |
| `ORIGIN` | from `SITE_ADDRESS` | Public address, for example `https://collection.example.org`. Set this when another proxy handles HTTPS |
| `TRUSTED_PROXIES` | `private_ranges` | Proxies allowed to pass the original address and protocol |
| `XFF_DEPTH` | `1` | How far back in `X-Forwarded-For` the visitor's address is. Set `2` behind another proxy on the same server, so sign in limits count each visitor rather than the proxy |
| `HSTS_MAX_AGE` | `31536000` (one year) | Over HTTPS, browsers are told to use only HTTPS for this address for this many seconds. Set `0` while testing an address you may later serve over plain HTTP |
| `BODY_SIZE_LIMIT` | `512M` | Largest upload a signed in person can send (backups, images zips). Requests from people who are not signed in are always limited to 1 MB |
| `CADDY_AS_ROOT` | off | Caddy runs as the unprivileged `cml` user when the system allows ordinary users to open ports 80 and 443 (Docker does by default). Set to `1` only if Caddy cannot start |
| `DATABASE_URL` | bundled database | Use an external PostgreSQL instead of the bundled one (advanced) |
| `BETTER_AUTH_SECRET`, `SETTINGS_ENCRYPTION_KEY`, `INTERNAL_TOKEN` | generated into `data/secrets` | Override the generated secrets |
| `SETUP_CODE` | generated | Choose your own setup code |
| `DEMO_MODE`, `DEMO_USER_EMAIL` | off | Public demo server only: `DEMO_MODE=1` with the email of an active user shows a **Try the demo** button on the sign in page, sends no email and locks backups, email, users and sign in limits. See [Running a public demo](#running-a-public-demo) |
| `EMAIL_DEV_LOG` | off | Set to `1` to write emails (including sign in codes) to the container log instead of sending them, while no mail server is set up. For testing only |
| `PG_MEMORY_MB` | the container's memory limit, or the machine's memory | Memory the bundled database sizes itself for. Set it when the container shares a machine with other services |
| `PG_SHARED_BUFFERS` | a quarter of `PG_MEMORY_MB` (128 MB to 8 GB) | PostgreSQL `shared_buffers` |
| `PG_EFFECTIVE_CACHE_SIZE` | 60% of `PG_MEMORY_MB` | PostgreSQL `effective_cache_size` (a planner hint, not memory used) |
| `PG_WORK_MEM` | `16MB` | PostgreSQL `work_mem`, memory for each sort |
| `PG_MAINTENANCE_WORK_MEM` | `PG_MEMORY_MB` / 32 (64 MB to 1 GB) | PostgreSQL `maintenance_work_mem`, used by index builds and vacuum |
| `PG_RANDOM_PAGE_COST` | `4` | PostgreSQL `random_page_cost`. The PostgreSQL default; lower values such as `1.1` are often suggested for SSDs but made one or two letter searches about four times slower in testing |
| `PG_JIT` | `off` | PostgreSQL `jit`. Off because compiling queries cost more than it saved on this app's short queries |

The container log shows the memory values chosen at each start. For a 4 GB container they are 1 GB shared buffers, about 2.4 GB effective cache size, 16 MB work memory and 128 MB maintenance memory. The `PG_` settings apply to the bundled database only; an external database is tuned by whoever runs it.

## Trying it without a mail server

To test on your own computer without SMTP, add `EMAIL_DEV_LOG: "1"` under `environment` in `docker-compose.yml` and start the container. In the setup wizard leave the mail server blank and finish. Every email, including sign in codes, is then written to the log:

```
docker compose logs -f collection-mgr | grep -A3 "email:dev"
```

Once you save real mail server details in Settings, Email, the app sends email as normal. Do not use log only email on a server other people can reach.

## Behind an existing proxy

On a shared server where Caddy, Traefik or nginx already handles HTTPS, set `SITE_ADDRESS: ":80"`, map a different port (for example `"127.0.0.1:8080:80"`), set `ORIGIN` to the public `https://` address, set `XFF_DEPTH: "2"`, and point your proxy at that port. Run one container, with its own data folder, per collection.

Your proxy must pass the original host and protocol, or sign in fails. For nginx:

```
server {
    server_name collection.example.org;
    client_max_body_size 512m;            # match BODY_SIZE_LIMIT
    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_read_timeout 300s;          # imports, Publish website, backups
        proxy_request_buffering off;
    }
}
```

Then add HTTPS with `certbot --nginx -d collection.example.org`. A complete example, used for the public demo, is in [deploy/demo](../deploy/demo/README.md).

## Running a public demo

A demo server lets anyone try the staff app without an account. Set `DEMO_MODE: "1"` and `DEMO_USER_EMAIL` to the email of a user you add in Settings, Users (the User role is best). The sign in page then shows **Try the demo**, which signs the visitor in as that user without an email. While demo mode is on, the app sends no email at all, Settings, Backups is closed, and Settings, Email, Users and Sign in security can be looked at but not changed. Keep `BODY_SIZE_LIMIT` small. Everyone shares the one account, so put the server back to its starting data every night; [deploy/demo](../deploy/demo/README.md) has the scripts and step by step instructions.

## Testing stocktake on a phone over your local network

The stocktake scan page uses the phone camera and works offline. Browsers only allow the live camera and offline mode on a secure (HTTPS) address, so a plain `http://192.168.x.x` address is not enough. A real installation with a domain name already has HTTPS. To test on a local network:

1. **Give Caddy the computer's network address.** Set `SITE_ADDRESS` to the address, for example `SITE_ADDRESS: "192.168.68.100"`, and remove any `ORIGIN: http://...` line from your local settings (the container then uses `https://192.168.68.100`). Restart with `docker compose up -d`. Caddy makes a certificate for the address from its own local certificate authority.
2. **Trust Caddy's certificate on the phone.** Copy `data/caddy/pki/authorities/local/root.crt` to the phone (by email to yourself or a file share), then install it:
   - **iPhone:** open the file, install the profile in Settings, General, VPN and Device Management, then turn on full trust in Settings, General, About, Certificate Trust Settings.
   - **Android:** Settings, Security, More security settings (or Encryption and credentials), Install a certificate, CA certificate.
3. **Open `https://192.168.68.100/admin` on the phone** and sign in. The camera and offline scanning now work. Remove the certificate from the phone when you finish testing.

A quicker option for Android only: in Chrome open `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, add `http://192.168.68.100`, enable it and relaunch Chrome. iPhones have no such option.

Without HTTPS the scan page still works for testing: **Take photo of label**, typing a number and a USB or Bluetooth barcode scanner all record objects, but the live camera and opening the page with no connection do not.

## Installing the staff app on phones and computers

Staff can install the app from the browser (Add to Home Screen on iPhone and Android, the install icon in Chrome and Edge on a computer); it then opens in its own window with your logo. Browsers only offer this on a secure (HTTPS) address, or `http://localhost` on the same computer. A real installation with a domain name already qualifies. On a local network test, use the same HTTPS steps as for stocktake above, or the Android Chrome flag. The name, colour and icon come from Settings, Branding.
