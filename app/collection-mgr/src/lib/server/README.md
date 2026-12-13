# Server modules

All business rules of the staff app live here, one module per area. Routes in `src/routes` stay thin: they read the form or query, call one of these functions, and turn a rule error (such as `ObjectRuleError`) into a message for the person. Everything here runs on the server only (SvelteKit refuses to send `lib/server` code to the browser).

Common patterns:

- **Database:** `db()` and `schema` from `db.ts`. The app's database role cannot DELETE collection data ([ADR 0006](../../../../../docs/adr/0006-logical-deletes-enforced-by-the-database.md)), so retire records with a status or an `active` flag.
- **Change history:** call `audit()` from `audit.ts` after every create, edit and status change.
- **Settings:** `getSetting()` and `saveSetting()` from `settings.ts`; never hard code a default ([ADR 0010](../../../../../docs/adr/0010-every-default-lives-in-the-settings-registry.md)).
- **Rule errors:** each module exports a `...RuleError` class whose message is written for the person using the app.
- **Background work:** queue it with `enqueue()` from `jobs.ts`; timers (`start...` functions) are started once from `hooks.server.ts`.
- **Public output:** `site-data.ts` and `api.ts` read only the `public_*` views (user field names and types through `public_user_field`) ([ADR 0007](../../../../../docs/adr/0007-public-output-reads-only-the-public-views.md)).

Each file opens with a header that explains its purpose and logic in more detail; this table is the map.

| Module | Purpose |
| --- | --- |
| `api.ts` | The open API (read only, /api/v1). |
| `app-icon.ts` | Icons for installing the staff app (web app manifest and Apple touch icon), drawn with sharp from Settings, Branding and cached in memory until the branding changes. |
| `attachments.ts` | Attachments: documents linked to an object, such as deeds of gift, receipts, condition reports or letters. |
| `audit.ts` | Change history. |
| `auth-paths.ts` | Which of the sign in library's own web addresses (/api/auth/*) answer at all. |
| `auth.ts` | Sign in with Better Auth, using emailed one time codes only (ADR 0005). |
| `backups.ts` | Backups and restore. |
| `branding-files.ts` | Logo files for Settings, Branding. |
| `cache.ts` | A small in-memory cache for numbers that are slow to count on a large collection (dashboard counts, open API totals). |
| `catalogue.ts` | Rights statements, collection groups and valuations. |
| `contacts.ts` | Contacts: the people and organisations the collection deals with (the party table). |
| `counts.ts` | SQL helpers for counting several things in one pass over a table (capacity work, the Team, 4 December 2026). |
| `crypto.ts` | Encryption for secrets kept in settings (the SMTP password), so a database dump alone does not reveal them. |
| `db.ts` | The staff app's database connection. |
| `demo.ts` | Demo mode: a public demonstration server where visitors sign in with one button (ADR 0016). |
| `dublin-core.ts` | Simple Dublin Core for the open API: maps a Public object to the 15 DCMI elements and writes JSON-LD or oai_dc XML ([ADR 0019](../../../../../docs/adr/0019-dublin-core-in-the-open-api.md)). |
| `email.ts` | Email through the SMTP settings in Settings, Email (nodemailer). |
| `env.ts` | Server configuration from environment variables. |
| `exits.ts` | Object exit (Spectrum: Object exit). |
| `export.ts` | CSV export of the collection or any filtered Objects list, so nobody is locked in. |
| `ical.ts` | iCalendar (RFC 5545) feed of one person's roster entries, for Google, Apple or Outlook calendars. |
| `import-ehive.ts` | Import from eHive: an eHive CSV report (Detail view) is mapped column by column and location by location by an Admin, converted to objects JSON and run through the JSON import; images follow from a zip. |
| `import-json.ts` | JSON import: the file made by Export JSON (or written by hand or another system in the same format, see src/lib/object-json.schema.json) adds new objects and updates existing ones. |
| `import-stories.ts` | Stories file import: a JSON file of stories (src/lib/stories-json.schema.json) adds stories to objects already in the collection, or updates their stories. |
| `import.ts` | CSV import (Spectrum: Object entry, or moving an existing collection in). |
| `jobs.ts` | Background jobs with pg-boss (queue tables live in the pgboss schema of the same PostgreSQL database, so nothing extra runs in the container). |
| `loan-sql.ts` | Small SQL pieces about loans that object lists, counts and reminders share. |
| `loans.ts` | Loans in and out (Spectrum: Loans in, Loans out), simplified. |
| `location-tree.ts` | Pure helpers for the location tree (unit tested). |
| `locations.ts` | The location hierarchy (Admin only). |
| `lookups.ts` | Pick lists (object type, materials, condition, hazard types with their handling notes, and the various reasons) that Admins manage in Settings, Pick lists. |
| `markdown.ts` | Safe Markdown rendering for public output (stories in the open API). |
| `media.ts` | Media files for objects. |
| `messages.ts` | Roster messages. |
| `object-filters.ts` | Objects list filters read from the address, so the list, its CSV and JSON export and label printing all select exactly the same objects. |
| `object-json.ts` | JSON export of objects: full records with their related data (location path, collection, parts, media and attachment details, stories, valuations, location history and Spectrum actions), in the format described by src/lib/object-json.schema.json and docs/object-json.md. |
| `objects.ts` | Objects: entry, review, accessioning, cataloguing, moves and Admin corrections. |
| `openapi.ts` | The OpenAPI 3.1 description of the open API, served at /api/v1/openapi.json. |
| `page-data.ts` | Data many record pages need: pick lists, locations, groups, rights and display settings. |
| `profiles.ts` | User profiles: profile picture, job role and bio. |
| `reminders.ts` | Weekly reminder email (Settings, Features, on at install): once a week, at the day and hour chosen there, every active Admin gets a list of objects waiting in Object entry for longer than the waiting time in Defaults. |
| `roster-feed.ts` | Private calendar feed links. |
| `roster-jobs.ts` | Roster background work, checked every minute: create entries for repeats, send email notices (at once, or in daily or weekly summaries, as each person chose in Profile) and the day before reminders. |
| `roster.ts` | Staff roster: duties, roster entries and their repeats, clash checks, the hours report and the email notices queue. |
| `settings.ts` | Reading and saving Admin settings (ADR 0010). |
| `sign-in-limits.ts` | Sign in limits (security review M1, the Team, 5 December 2026). |
| `site-data.ts` | The website snapshot: everything the Astro build needs, read only from the public view (public_object, public_media, public_collection_group, public_location; see migration 0004; public_story and public_attachment, see migration 0006). |
| `site.ts` | Publishing the public website. |
| `staff-access.ts` | What the Staff role may open (pure, unit tested). |
| `stocktake.ts` | Stocktake (Spectrum: Inventory), simplified. |
| `stories.ts` | Stories about an object: memories, oral history notes or research. |
| `unavailability.ts` | Unavailable time: once (from a date and time to a date and time, or whole days) or weekly on chosen weekdays. |
| `user-rules.ts` | Lockout safeguards for user management (pure functions, unit tested). |
| `user-fields.ts` | User fields: the extra fields Admins add in Settings, User fields (definitions in `user_field`, values in each record's `user_fields` jsonb). |
| `users.ts` | Staff user accounts managed in Settings, Users. |
| `web-links.ts` | Website addresses for QR codes on labels. |
