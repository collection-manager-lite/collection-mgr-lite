# Dashboard mockup

The first mockup of the staff dashboard for Collection Manager Lite. Original design: [Collection Manager Lite dashboard](https://claude.ai/artifact/KwCPK8wJ6W18cX4FQHBBMv) (3 December 2026).

All names and counts (Riverbend Shire Museum, Sam Taylor and so on) are invented sample data.

## Files

| File | What it is |
| --- | --- |
| `dashboard-desktop.png` | Desktop, light mode, Admin view (1440 px wide) |
| `dashboard-desktop-dark.png` | Desktop, dark mode, Admin view |
| `dashboard-phone.png` | Phone, light mode (390 px wide) |
| `dashboard-desktop.html`, `dashboard-desktop-dark.html`, `dashboard-phone.html` | Static HTML versions you can open in any browser. Buttons and links do nothing. |
| `source/` | The original design files as published (`Main.dc.html`, `Phone.dc.html`, `canvas.json`). These need the design tool's runtime to render, so use the static HTML or PNGs to view them. |

## What the mockup shows

- A branded header (organisation name and logo, header colour and accent colour are branding settings), with Help, a light and dark mode toggle, the signed in user and their role, and Log out.
- A side menu for the main areas, with an Administration section (Users, Settings) shown only to Admins.
- One card per stage of an object's life: Object entry, Acquisition and accessioning, Cataloguing, Locations and movement, Media and publishing, Object exit. Each card has a headline count, rows that drill down, items needing attention in amber, a "?" help button and a link to the full list.
- A Recent activity list.
- On a phone the side menu becomes a menu button and the cards stack into one column.

## Notes against the design plan

- The plan describes four dashboard cards (Onboarding, Collection, Locations, Media and publishing). This mockup splits them into six cards that follow the Spectrum stages. Which layout to build is still to be decided.
- Tablet layout is a guess: the side menu shrinks to an icon rail and cards go two across.
