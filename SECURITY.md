# Security policy

Collection Manager Lite holds collection records, valuations and people's contact details, so the Team takes security reports seriously. Thank you for helping keep museums' data safe.

## Reporting a problem

**Please report security problems privately, never in a public issue, pull request or discussion.**

Use GitHub's private reporting: open the repository's **Security** tab and choose **Report a vulnerability** ([direct link](https://github.com/collection-manager-lite/collection-mgr-lite/security/advisories/new)). Only the Team can see the report.

Please include:

- The version you tested (shown under About in the staff app, or the image tag).
- What an attacker could do, and what they need first (for example a User account, or nothing at all).
- Steps or a small proof of concept to reproduce it.

Test only against your own installation or the public demo, never against a museum's live system, and do not read, change or keep data that is not yours.

## Scope

In scope:

- The staff app, open API, IIIF and Dublin Core endpoints, and the public website build, in the latest release.
- The published container image (`ghcr.io/collection-manager-lite/collection-mgr-lite`), including its Caddy, PostgreSQL and Node setup.
- The release and CI workflows in this repository.

Out of scope:

- A museum's own server, network, proxy or email settings, and installs changed from the published image or older than the latest release.
- The data on the public demo server, which is sample data and is reset every night. Problems in the demo's code are in scope; please do not try to deny service to it.
- Reports from automated scanners with no proof of a real impact, missing headers with no exploit, and social engineering of the Team.

## What happens next

- The Team acknowledges the report as soon as it can. This is a volunteer project, so please allow a few days.
- The Team confirms the problem, agrees a fix and a disclosure date with you, and publishes a fixed release with a GitHub security advisory.
- You are credited in the advisory unless you would rather not be.

How the Team handles a report from start to finish is written down in [docs/incident-response.md](docs/incident-response.md).

## Supported versions

Only the latest release receives security fixes. Upgrade by pulling the newest image (`ghcr.io/collection-manager-lite/collection-mgr-lite:latest`); see [docs/install.md](docs/install.md).

## Background

The project's own security review, the fixes made and the known technical debt are in [docs/SECURITY-REVIEW.md](docs/SECURITY-REVIEW.md). CI runs `npm audit`, gitleaks, Semgrep, Trivy and an OWASP ZAP baseline scan on every push to `main` and every pull request.
