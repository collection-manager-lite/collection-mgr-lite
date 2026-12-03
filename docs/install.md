# Installing Collection Manager Lite

Collection Manager Lite runs as one Docker container that holds the app, its PostgreSQL database and a web server with automatic HTTPS. Everything it stores lives in one `data` folder, so backing up means copying that folder.

## What you need

- A computer or server with [Docker](https://docs.docker.com/get-docker/) and Docker Compose.
- For a public address: a domain name (for example `collection.example.org`) pointing at the server, with ports 80 and 443 open.
- Mail server (SMTP) details, so the app can email sign in codes. Your IT provider or email host can give you these.

## Install

1. Get the code and go into its folder:

   ```
   git clone https://github.com/kevinJread/collection-mgr-lite.git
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

## Settings you can pass to the container

Only addresses and secrets are set this way. Everything else is configured by an Admin in the app's Settings.

| Variable | Default | Purpose |
| --- | --- | --- |
| `SITE_ADDRESS` | `:80` | Your domain for automatic HTTPS, or `:80` for plain HTTP behind another proxy |
| `ORIGIN` | from `SITE_ADDRESS` | Public address, for example `https://collection.example.org`. Set this when another proxy handles HTTPS |
| `TRUSTED_PROXIES` | `private_ranges` | Proxies allowed to pass the original address and protocol |
| `DATABASE_URL` | bundled database | Use an external PostgreSQL instead of the bundled one (advanced) |
| `BETTER_AUTH_SECRET`, `SETTINGS_ENCRYPTION_KEY`, `INTERNAL_TOKEN` | generated into `data/secrets` | Override the generated secrets |
| `SETUP_CODE` | generated | Choose your own setup code |
| `EMAIL_DEV_LOG` | off | Set to `1` to write emails (including sign in codes) to the container log instead of sending them, while no mail server is set up. For testing only |

## Trying it without a mail server

To test on your own computer without SMTP, add `EMAIL_DEV_LOG: "1"` under `environment` in `docker-compose.yml` and start the container. In the setup wizard leave the mail server blank and finish. Every email, including sign in codes, is then written to the log:

```
docker compose logs -f collection-mgr | grep -A3 "email:dev"
```

Once you save real mail server details in Settings, Email, the app sends email as normal. Do not use log only email on a server other people can reach.

## Behind an existing proxy

On a shared server where Caddy, Traefik or nginx already handles HTTPS, set `SITE_ADDRESS: ":80"`, map a different port (for example `"8080:80"`), set `ORIGIN` to the public `https://` address, and point your proxy at that port. Run one container, with its own data folder, per collection.
