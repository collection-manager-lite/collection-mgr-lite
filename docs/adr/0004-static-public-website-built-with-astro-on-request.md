# 4. Static public website built with Astro on request

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decided by:** the Team

## Context

Each collection wants a public website. A live site served from the staff database would widen the attack surface, slow the staff app under public load, and risk showing private data through a bug.

## Decision

Build the public website as static files with Astro when a User or Admin presses Publish website (optional auto publish, off at install). The staff app writes a snapshot of public data, copies the templates in `app/website` (plus any overrides in `/data/site-templates`), runs `astro build`, indexes it with Pagefind and switches the `current` link. Caddy serves `/data/site/live`, which points at `current` only while the Public website switch is on.

## Consequences

- The public site works without JavaScript, is fast and search engine friendly, and keeps working if Node is down.
- Changes appear on the website only after the next publish; staff can preview first and roll back to the previous build.
- Branding and layout options are written into the Astro config at build time, so there is no runtime theming code on the public site.
