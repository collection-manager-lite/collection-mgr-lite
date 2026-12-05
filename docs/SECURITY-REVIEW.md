# Security review and technical debt

Review of the design (`plans/`) and the code at commit `dc44559`, with hands on testing of a local instance. Done by the Team, 5 December 2026.

## The answer

**Fix two High issues before the first public release; the rest can follow in normal work.** The foundations are sound: the role guard, the public only data views, the open API and the sign in code storage all held up under testing. But two gaps let an ordinary signed in person do real harm:

1. **H1. Stored cross site scripting on the public website.** Any User can put script in an object title. It runs for anyone who opens the object's public page or the staff preview, and because the website and the staff app share one address, it can act as a signed in Admin. Confirmed end to end.
2. **H2. Any signed in person, Staff included, can delete any file in the media folder** (collection images, documents) through a sign in library endpoint the app never meant to expose. Confirmed end to end.

Five Medium issues follow: sign in codes have no request limit on the real sign in form (the design plan says they do), an Admin restoring a crafted backup gets code execution in the container, a single anonymous request can use over a gigabyte of memory, an images zip can expand without limit, and there is no Content Security Policy or HSTS.

The recommended order is: H1 and H2 now (both are small changes), then M1 to M5, then add the automated tools in [Tooling](#recommended-tooling-and-mcps) so these classes of bug are caught in CI.

## How the review was done

- **Design:** read `plans/design-plan-v1.0.md` and `plans/data-model.md` against the code.
- **Code:** read every route under `app/collection-mgr/src/routes`, the server library, the website templates, `Dockerfile`, `docker/`, and both CI workflows.
- **Pen test:** built the Docker image and ran it inside a throwaway cloud container (never against a real install or any outside host), with the `hitchhiker` sample data and four accounts (Admin, User, Staff, second User). Tests were run with curl and a headless browser.
- **Scanners:** `npm audit` ran. Semgrep, gitleaks and Trivy could not run in the review environment (network policy), so a manual secret search of the git history was done instead and those tools are recommended below.
- **Limits:** the test image left out `ffmpeg`, `poppler-utils` and `unzip` (the package mirror was blocked), so video posters, PDF previews and an actual restore were reviewed in code only. Findings marked "code confirmed" were not exploited live.

## Findings by severity

| ID | Severity | Finding | Status |
|----|----------|---------|--------|
| H1 | High | Stored XSS on public object pages through the JSON-LD block | Confirmed |
| H2 | High | Any signed in person can delete any media file through `/api/auth/update-user` | Confirmed |
| M1 | Medium | No request limit on sign in codes through the sign in form | Confirmed |
| M2 | Medium | Restoring an uploaded backup runs its SQL as the database superuser | Code confirmed |
| M3 | Medium | Anonymous requests can send 512 MB bodies, using over 1 GB of memory | Confirmed |
| M4 | Medium | Images zip entries are read whole into memory with no size cap (zip bomb) | Code confirmed |
| M5 | Medium | No Content Security Policy, no HSTS, no headers at all on the public site | Confirmed |
| L1 | Low | Host header is reflected into API links that are cached publicly | Confirmed |
| L2 | Low | User enumeration by sign in response time | Code confirmed |
| L3 | Low | API keys accepted in the query string | Code confirmed |
| L4 | Low | Setup code has no attempt limit | Code confirmed |
| L5 | Low | Container and CI hardening gaps (Caddy as root, unpinned images and actions, no workflow permissions) | Code confirmed |
| L6 | Low | Dependency advisories (1 high, 4 moderate, 4 low, none in the app's own runtime path) | Confirmed |
| L7 | Low | Site build child process inherits every secret | Code confirmed |

### H1. Stored XSS on public object pages (High)

**What happens.** `app/website/src/layouts/Base.astro:48` writes `JSON.stringify(jsonLd)` into a `<script type="application/ld+json">` block with `set:html`. `JSON.stringify` does not escape `<`, so a title (or maker, description, tags, credit line) containing `</script><script>...` closes the block and runs script. The JSON-LD object is built from these fields in `app/website/src/pages/objects/[number].astro:27`.

**Evidence.** Signed in as a User (not Admin), the title of `OBJ-000001` was set to:

```
Towel</script><script>fetch('/admin/settings/users').then(r=>r.text()).then(t=>{document.title='PWNED '+(t.match(/admin@test.local/)?'saw admin user list':'no')})</script>
```

The User then published the website. A browser signed in as Admin opened `/objects/OBJ-000001/` and the page title became `PWNED saw admin user list`, meaning the script read an Admin only page with the Admin's session. The same happened on the staff preview at `/admin/website/preview/objects/OBJ-000001/`.

**Why it is High.** The public site and the staff app are served from the same origin by Caddy, so script on any public page can call every staff form action as whoever is signed in (for example add a new Admin). Any User can plant it.

**Fix.**
1. Escape before writing: `JSON.stringify(jsonLd).replace(/</g, '\\u003c')` in `Base.astro`.
2. Add a Content Security Policy to the website and the staff app (see M5).
3. Longer term, consider serving the public website on its own host name (for example `www.` and `collection.`), so a website bug can never reach staff sessions.
4. Add a regression test that builds a page with `</script>` in every public text field.

The other HTML outputs were checked and are safe: Markdown is rendered with raw HTML escaped and links allow listed (nine payloads tried, none ran), `paragraphs()` escapes, and the staff app uses `{@html}` only for help, barcodes, QR codes and escaped Markdown.

### H2. Any signed in person can delete any media file (High)

**What happens.** Better Auth exposes `POST /api/auth/update-user`, which lets the signed in person set the core `name` and `image` fields to any value. The app treats `image` as a trusted path on the media volume: when a profile picture is replaced, `app/collection-mgr/src/lib/server/profiles.ts:90` deletes the old `image` path with `rm(mediaPath(target.image))`. `mediaPath` keeps the path inside `/data/media` but allows any file there. The request guard in `hooks.server.ts` only covers `/admin`, so Staff can reach `/api/auth/*` too.

**Evidence.** A canary file `/data/media/originals/1/precious.jpg` was created. As a User:

```
POST /api/auth/update-user  {"image":"originals/1/precious.jpg"}   -> {"status":true}
POST /admin/profile?/save   (new picture)                          -> "Profile saved."
```

The canary file was gone. The same call set the display `name` to `<img src=x onerror=alert(1)>`, so `name` and `first_name` can now disagree (Svelte escaping stops that becoming XSS). Attempts to set `role` and `canManageRoster` were correctly refused (`FIELD_NOT_ALLOWED`).

**Why it is High.** It breaks rule 8 (logical deletes only) and lets the lowest role destroy collection images and documents with no record in the audit log.

**Fix.**
1. Turn off the Better Auth endpoints the app does not use with `disabledPaths` in `createAuth()` (`app/collection-mgr/src/lib/server/auth.ts`), at least `/update-user`, `/change-email`, `/delete-user`, `/email-otp/reset-password`, `/email-otp/request-password-reset`, `/email-otp/verify-email` and `/sign-in/email-otp` if the app keeps using its own form actions. Better yet, allow only the paths the app needs.
2. In `profiles.ts`, only read or delete a picture whose path matches `avatars/<that user's id>-<hash>.webp`.
3. Add an integration test that calls every `/api/auth/*` path as a User and as Staff.

### M1. No request limit on sign in codes through the sign in form (Medium)

**What happens.** The sign in page calls `auth().api.sendVerificationOTP` and `auth().api.signInEmailOTP` directly (`app/collection-mgr/src/routes/admin/signin/+page.server.ts:29` and `:46`). Better Auth applies its rate limits (`auth.ts:69` and `:105`) only to HTTP requests through its own router, so the limits never apply to the form. The design plan says "Repeated failed attempts are rate limited" (`plans/design-plan-v1.0.md:229`).

**Evidence.** Twelve code requests for the same address in a row all succeeded and sent twelve emails. The same request through `/api/auth/email-otp/send-verification-otp` was limited after five, as designed. Each code still allows only five wrong tries before it stops working (confirmed: the right code was refused after six wrong ones).

**Why it matters.** An attacker can keep asking for a fresh code and try five guesses each time. That is a 1 in 200,000 chance per round, with no ceiling on rounds, and it floods the person's inbox.

**Fix.** Add a limiter shared by the form actions, keyed on both the email address and the client address, stored in PostgreSQL so it survives restarts. For example at most 5 codes per address per 15 minutes and a lockout of the address for an hour after 3 used up codes, with an audit entry. Keep the same response either way.

### M2. Restoring an uploaded backup runs its SQL as the database superuser (Medium)

**What happens.** An Admin can upload a backup in Settings, Backups and ask for a restore. `docker/cml-restore:91` pipes the dump into `psql -U postgres`, the superuser. A crafted dump can run `COPY ... TO PROGRAM`, which runs shell commands in the container. A full backup can also bring `site-templates`, which are Astro code run at the next publish with every secret in its environment (see L7). The only check is that the zip has a `manifest.json` and `database.sql.gz` (`app/collection-mgr/src/lib/server/backups.ts`).

**Why it matters.** Admins are trusted, but a stolen Admin session (for example through H1) becomes full control of the container and its secrets.

**Fix.**
1. Restore as a non superuser role that owns the `collection` database, not as `postgres`.
2. Sign backups made by this install with an HMAC from a key in `/data/secrets`, and ask for typed confirmation ("this backup was not made here") before restoring any other file.
3. Never restore `site-templates` from an uploaded backup without a separate tick and warning.

### M3. Anonymous requests can use over a gigabyte of memory (Medium)

**What happens.** `docker/entrypoint.sh:153` sets `BODY_SIZE_LIMIT=512M` for every route, and the sign in form reads the whole body before any check.

**Evidence.** One anonymous 300 MB POST to `/admin/signin?/send` raised the container's memory from 308 MB to 1.73 GB for several seconds. A handful at once would stop a small server.

**Fix.** Set a small default limit (for example 1 MB) and allow large bodies only on signed in upload routes. Caddy can enforce this per path with `request_body { max_size ... }`, before Node sees the request.

### M4. Images zip bomb (Medium)

**What happens.** The images zip may be up to 500 MB (`app/collection-mgr/src/lib/server/import.ts:43`), and `readZipEntries` (`import.ts:96`) reads each wanted entry fully into memory with no check of its uncompressed size. A small zip that expands to many gigabytes will crash the app. There is no zip slip risk, because entry names are never used as file paths.

**Fix.** Before opening an entry, refuse it when `entry.uncompressedSize` is above Settings, Media sizes' upload limit, and stop when the total uncompressed size passes a set ceiling.

### M5. No Content Security Policy or HSTS (Medium)

**What happens.** The staff app sets `X-Content-Type-Options`, `Referrer-Policy` and, under `/admin`, `X-Frame-Options` (`hooks.server.ts:87`). There is no `Content-Security-Policy` anywhere except on attachments, no `Strict-Transport-Security`, and the static public site served by Caddy sends no security headers at all (confirmed with `curl -I`).

**Fix.** In the Caddyfile add, for HTTPS installs, `Strict-Transport-Security "max-age=31536000"` and for the website `X-Content-Type-Options nosniff`, `Referrer-Policy`, `X-Frame-Options SAMEORIGIN` and a CSP such as `default-src 'self'; img-src 'self' data:; script-src 'self'; object-src 'none'; base-uri 'self'`. In the staff app turn on SvelteKit's `kit.csp` with nonces. A CSP would have blocked the H1 payload.

### Low findings

- **L1. Host header reflected and publicly cached.** With no `ORIGIN` set, links in API responses use the request's Host header (`Host: evil.example` gave `http://evil.example/...` links), and API responses carry `Cache-Control: public, max-age=60`. A shared cache in front could store poisoned links. Better Auth also warns that `baseURL` is unset (`auth.ts:41`). Fix: when `SITE_ADDRESS` is a domain, always set `ORIGIN`; refuse other Host values in Caddy; ask for the public address in the setup wizard.
- **L2. User enumeration by timing.** The sign in form waits for the email to be sent only when the address belongs to an active user, so real addresses answer more slowly. Fix: send the email in the background (pg-boss) and return straight away.
- **L3. API keys in the query string.** `api.ts:120` accepts `?api_key=`, which ends up in proxy logs and browser history. Fix: header only, or document it as discouraged.
- **L4. Setup code attempts are not limited.** The code is about 40 bits and only matters until setup is finished, but there is no attempt counter (`app/collection-mgr/src/routes/admin/setup/+page.server.ts:38`). Fix: lock the wizard for a minute after five wrong codes.
- **L5. Container and CI hardening.** Caddy runs as root (`docker/entrypoint.sh:157`); it can bind ports 80 and 443 as an ordinary user with `setcap cap_net_bind_service`. Base images and GitHub Actions are pinned by tag, not digest or commit. `.github/workflows/ci.yml` has no `permissions:` block, so it gets the repository default token rights. `trusted_proxies` defaults to all private ranges, which on a local network lets any machine there choose its own `X-Forwarded-For`. Fix: run Caddy as `cml`, pin by digest and commit SHA (Dependabot keeps them fresh), add `permissions: contents: read` to CI, and default `TRUSTED_PROXIES` to none unless another proxy is in front.
- **L6. Dependency advisories.** `npm audit` reports 9 (1 high, 4 moderate, 4 low). The high one is an old `@sveltejs/kit@2.70.4` pulled in by `bits-ui` through `runed`; the app itself runs `@sveltejs/kit@3.4.1`, which is clean. The moderate ones are the `esbuild` dev server inside `drizzle-kit`, used only in development. Fix: add `overrides` in `app/package.json` for `runed` and `cookie`, and watch for a `drizzle-kit` release without `@esbuild-kit`.
- **L7. Site builds inherit every secret.** `app/collection-mgr/src/lib/server/site.ts:190` passes the whole environment (`BETTER_AUTH_SECRET`, `SETTINGS_ENCRYPTION_KEY`, `INTERNAL_TOKEN`) to the Astro build, which runs template overrides from `/data/site-templates`. Fix: pass only the variables the build needs.

### What held up

These controls were tested and worked, and are worth keeping as they are:

- **Role guard.** 23 addresses tried as Staff, User and signed out, including `..`, `%2e%2e`, double slashes and upper case. Staff were refused everything outside roster, messages, profile, help and About; Users were refused Settings, Locations and backup downloads.
- **Roster and messages.** Messages, unavailable time and roster changes check the owner or the Manage Roster tick in the server, not just the page.
- **Public data.** With the open API on, a Private object, its IIIF manifest and non public media all answered 404. Sort and page size inputs are validated.
- **API limits.** 60 a minute per address held, and a forged `X-Forwarded-For` did not reset it.
- **Sign in codes.** Stored hashed, five tries per code, ten minutes, sign up off, inactive users get no session.
- **CSRF.** A cross site form post was refused ("Cross-site POST form submissions are forbidden"); cookies are `HttpOnly`, `SameSite=Lax` and `Secure` on HTTPS.
- **Files.** Attachments are served with `nosniff`, a sandbox CSP and download for unsafe types; media types come from an allow list; sharp limits input pixels; profile pictures are re-encoded and stripped of metadata.
- **Secrets and database.** API keys and calendar feed tokens are stored as hashes; secrets are compared in constant time; the SMTP password is encrypted with AES-256-GCM; PostgreSQL listens on a socket only; the app's database role cannot `DELETE`. No secrets were found in the git history.

## Technical debt

Ranked by how much each item raises security risk.

1. **No security or authorisation tests.** There are 116 unit tests, mostly pure functions, and one database test. Nothing exercises routes as each role, so H1 and H2 would not have been caught. Add route level tests per role, an `/api/auth/*` exposure test and an output escaping test for the website.
2. **Two guards with a gap between them.** Staff app pages are guarded by path in `hooks.server.ts`, while Better Auth endpoints under `/api/auth` sit outside that guard with their own defaults. Make the auth surface an explicit allow list (see H2).
3. **Rate limiting in three places, missing in a fourth.** The API has its own in memory limiter, Better Auth has another, and the sign in form has none. Both limiters are lost on restart and, behind Docker's port proxy, can see every client as one address. One shared limiter module backed by PostgreSQL would cover all of them.
4. **Website and staff app share an origin.** Convenient for one container, but it turns any website bug into a staff app bug. Plan for an optional second host name.
5. **Restore runs as root and superuser in a shell script.** Hard to test and powerful. Move the checks into the app and give the restore step the least privilege it needs.
6. **Large modules.** `packages/db/src/schema.ts` (1150 lines), `lib/server/objects.ts` (1000), `lib/server/stocktake.ts` (970) and `lib/server/import-json.ts` (864) are getting hard to review. Split by concern when next touched.
7. **No dependency automation.** No Dependabot or Renovate config, and the image is never scanned. See below.
8. **Docker build needs plain HTTP package mirrors.** The `apt-get` step uses `http://` sources. Packages are signed, so this is not a security hole, but builds fail on networks that only allow HTTPS.

## Recommended tooling and MCPs

**Add to CI first (free, low effort):**

| Tool | What it catches | How |
|------|-----------------|-----|
| Dependabot | Vulnerable npm packages, Docker base images and GitHub Actions | `.github/dependabot.yml` with `npm` (in `/app`), `docker` and `github-actions` |
| `npm audit --omit=dev` or osv-scanner | Known advisories in the lockfile | A CI step that fails on high or critical |
| Semgrep Community Edition | Code patterns such as unescaped `set:html`, `child_process`, open redirects | `semgrep scan --config p/javascript --config p/typescript --config p/secrets` in CI; a custom rule for `set:html={JSON.stringify` would have caught H1 |
| gitleaks | Secrets in commits | CI step plus an optional pre-commit hook |
| Trivy | OS package and npm CVEs in the built image, Dockerfile mistakes | `trivy image` after the Docker build in `ci.yml` and `release.yml` |
| OWASP ZAP baseline | Missing headers, cookie flags, common web issues | `zap-baseline.py` against the container already started in the CI Docker job |

**GitHub settings.** CodeQL code scanning, secret scanning and push protection are free on public repositories; on this private repository they need GitHub's paid security add-ons, so turn them on when the repository goes public.

**MCP servers that would help Claude test the app later:**

- **Semgrep MCP** ([semgrep/mcp](https://github.com/semgrep/mcp), [announcement](https://semgrep.dev/blog/2026/semgrep-mcp-server)): lets Claude run Semgrep scans and write custom rules while reviewing changes. The most useful single addition.
- **GitHub MCP** (already connected): can read Dependabot and code scanning alerts once those are on, so a thread can triage them.
- **Trivy MCP** (Aqua Security's Trivy plugin, listed on [Glama](https://glama.ai/mcp/servers/integrations/aqua)): image and dependency scans from inside a conversation.
- **OWASP ZAP MCP** (community, for example [mcp-server-zap](https://pypi.org/project/mcp-server-zap/)): drives ZAP spidering and active scans against a local container. Community maintained, so review it before use and only point it at test instances.
- **Playwright** (already available in cloud sessions): was used for the H1 proof here and suits signed in multi role tests.
- **Commercial, only if the Team wants outside testing:** the Claude connector directory lists Horizon3 NodeZero (automated pen tests) and Pi Security (design reviews). Neither is needed at this stage.

A useful overview of code security MCP servers: [Code security MCP servers (DEV Community)](https://dev.to/grove_chatforest/code-security-mcp-servers-snyk-sonarqube-semgrep-trivy-codeql-and-beyond-4nln).

## Suggested next steps

1. Fix H1 and H2 with tests (small changes in `Base.astro`, `auth.ts` and `profiles.ts`).
2. Fix M1 and M3 together (sign in limiter and body size limits), then M5 headers.
3. Fix M2 and M4.
4. Add Dependabot, Semgrep, gitleaks, Trivy and ZAP baseline to CI.
5. Run this review again before the first public release, and after any change to sign in, roles, imports or publishing.
