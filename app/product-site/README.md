# Collection Manager Lite: product website

The public website that describes Collection Manager Lite itself: what it is, its features (collection management, digital asset management, the public website and the open API), sample screens, capacity figures, the licence, an about page and a contact form.

This is **not** the per museum public collection site, which lives in `/app/website` and is built by the staff app from Public records.

It is a static Astro site with one small server function for the contact form. The design is based on the [Smoketest](https://github.com/shipthemes/smoketest) theme by ShipThemes (MIT licence, see `THEME-LICENSE-MIT.txt`); everything here is released under the project's AGPL-3.0-only licence.

## Commands

Run these in `app/product-site` (it is a standalone package, not part of the `/app` workspaces, because it is deployed separately).

| Command | What it does |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | Site with hot reload on http://localhost:4321 (the contact function is not served; see below) |
| `npm run build` | Static site into `dist/` |
| `npm run preview` | Serve `dist/` locally |
| `npm run check` | Type check |
| `npm run icons` | Render the PNG icons and `favicon.ico` from `public/favicon.svg` |
| `npm run og` | Redraw `public/og-default.png` (the social preview) from the product name and description |

## Where things live

| What | Where |
|---|---|
| Product name, look, calls to action, contact form endpoint, SEO | `src/site.config.ts` |
| Capacity figures (every number on the site) | `src/data/capacity.ts` |
| Carousel screenshots and captions | `src/data/screens.ts`, images in `public/screens/` |
| Navbar links | `src/data/nav.ts` |
| Changelog entries (one per release, newest first) | `src/data/changelog.ts` |
| Walkthrough videos and their text versions | `src/data/walkthroughs.ts`, files in `public/videos/` |
| Pages | `src/pages/` (home, features, walkthroughs, product, licence, about, changelog, contribute, contact, privacy, thanks, 404) |
| Screenshot carousel | `src/components/sections/ScreenCarousel.astro` |
| Colours (light and dark) | `src/styles/presets.css` (the `ocean` preset, retuned to the app's teal) |
| Visual polish | `src/styles/craft.css`, see `DESIGN.md` |
| Contact form back end | `server/contact.ts` (any host), `api/contact.ts` (Vercel entry) |

## Updating the capacity figures

Edit `src/data/capacity.ts` only. The home page stats, the product info table, the FAQ and `llms.txt` all read from it. The source of the figures is the capacity analysis (`analysis/capacity-analysis.md` in the project files).

## Updating screenshots

Screenshots are WebP files in `public/screens/`: desktop shots cropped to 16:10 at 1600 px wide, phone shots 600 px wide. Add or reorder them in `src/data/screens.ts`.

## Keeping the Contribute page current

`src/pages/contribute.astro` is the plain language version of [CONTRIBUTING.md](../../CONTRIBUTING.md) and [SECURITY.md](../../SECURITY.md) (CLAUDE.md rule 15). When either changes, update this page in the same commit. The repository link comes from `REPO_URL` in `src/data/nav.ts`.

## Adding a changelog entry

Every tagged release gets an entry (CLAUDE.md rule 14). Add it at the top of `src/data/changelog.ts`: the version, the date (YYYY-MM-DD), a short plain title and one paragraph written for museum staff rather than developers. The Changelog page and `llms.txt` read from that file.

## The contact form

The form posts JSON to `/api/contact`. `server/contact.ts` checks it (required fields, email format, a hidden honeypot field, a small per address rate limit, no line breaks in headers) and emails it through your SMTP server with nodemailer, with the sender's address as Reply-To.

Set these environment variables in the host's project settings (never in the repository):

| Variable | Example | Notes |
|---|---|---|
| `SMTP_HOST` | `smtp.example.org` | Required |
| `SMTP_PORT` | `587` | 587 (STARTTLS) by default |
| `SMTP_SECURE` | `false` | `true` for SSL/TLS on port 465 |
| `SMTP_USER` | `website@example.org` | Leave out for a server without sign in |
| `SMTP_PASS` | | The SMTP password |
| `CONTACT_TO` | `hello@example.org` | Required: where messages go |
| `CONTACT_FROM` | `website@example.org` | The sender address; `SMTP_USER` by default |

Until `SMTP_HOST` and `CONTACT_TO` are set, the form tells visitors it is not connected yet and nothing is sent.

### Hosting on Vercel

1. Import the repository in Vercel and set **Root Directory** to `app/product-site`. The framework is detected as Astro (`vercel.json`).
2. Add the environment variables above under Settings, Environment Variables.
3. Deploy. Static pages are served from `dist/`; `api/contact.ts` becomes the `/api/contact` function.
4. Set the real address in `product.url` in `src/site.config.ts`, so canonical links and the sitemap are written.

To try the form locally, run `npx vercel dev` in this folder with the variables in a `.env.local` file (git ignored).

## Before launch

- `product.url` is set to https://collection-mgr.dat3.app (hosted on Vercel, project `collection-mgr-lite-site`).
- Set the SMTP variables and send a test message.
- Run `npm run og` once the address is set, so the social preview shows it.
