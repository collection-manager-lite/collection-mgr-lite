# Admin settings mockup

Mockups of the Settings panels that only Admins can see. Original design: [Collection Manager Lite dashboard](https://claude.ai/artifact/KwCPK8wJ6W18cX4FQHBBMv), "Admin settings" page (3 December 2026).

All names and counts (Riverbend Shire Museum, Sam Taylor and so on) are invented sample data. Values shown are the defaults from the design plan.

## Files

| File | Panel | What it shows |
| --- | --- | --- |
| `settings-branding` | Branding | Organisation name, light and dark logos, header and accent colours, website footer text, live preview and contrast check |
| `settings-users` | Users | User list with role and status, add a user (first name, last name, email, role), lockout safeguards |
| `settings-email` | Email | SMTP host, port, security, username, encrypted password, from name and address, send a test, recovery note |
| `settings-features` | Features | Public website (static site rebuilt on Publish, optional auto publish), open API and built site download, all off at install |
| `settings-defaults-numbering` | Defaults and numbering | Units, date format, time zone, currency, upload limit, object number prefix, accession number format |
| `settings-media-sizes` | Media sizes | Thumbnail, medium and large sizes and formats, GPS stripping, original download, Regenerate all |
| `settings-pick-lists` | Pick lists | All Admin lists, with Condition selected: reorder, rename, retire and restore labels |
| `settings-custom-fields` | Custom fields | 3 text and 2 date fields, each with a label and a Show on website switch |
| `settings-licences-rights` | Licences and rights | Default licence for descriptions and images, default rights holder, rights statements list |

Each panel comes as a `.png` (1440 px wide, light mode) and a static `.html` you can open in any browser. Buttons and links do nothing.

`source/` holds the original design files (`*.dc.html` and `canvas.json`). The pages reuse three shared parts: `Header.dc.html`, `Sidebar.dc.html` and `SettingsNav.dc.html`. They need the design tool's runtime to render, so use the static HTML or PNGs to view them.

## Guesses to confirm

- Settings has its own menu inside the main area, listing every panel.
- Condition labels sit inside Pick lists, because the plan stores them as a list.
- "Email reminders for waiting objects" on the Features panel is a guess based on the plan's optional notices.
- Backups and the website About page are in the menu but not drawn yet.
- Light mode only. Dark mode uses the same colours as the dashboard mockup.
