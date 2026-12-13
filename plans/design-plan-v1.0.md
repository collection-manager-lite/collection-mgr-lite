# Collection Manager Lite: Design Plan (Final v1.0)

Dec 3, 2026 · The Collection Mgr - Lite Team

> Source: the [live design plan](https://claude.ai/artifact/6xB1AN1Ygz8DA68PDkARzF), exported to Markdown on 3 December 2026.

## Recommendation

Build Collection Manager Lite as one SvelteKit and PostgreSQL app in a single Docker container that covers five of the nine Spectrum 5.1 primary procedures in a simplified form, with branding, in app help and publishing built in. Five design choices carry this:

1. **Scope:** Object entry, Acquisition and accessioning, Location and movement control, Cataloguing and Object exit in v1, with Loans in and out added in v1.1 and Inventory (stocktake) in v1.2.
2. **Data:** one Object record with a permanent object number and a separate accession number, a parent link for assemblies, an optional collection group, a mandatory location in a user defined tree, media with one primary item, any number of document attachments (with PDF preview) and stories, and one Public, Private or Restricted visibility setting. Nothing is ever physically deleted.
3. **UX:** a branded, responsive dashboard of six cards, one per Spectrum stage (Object entry, Acquisition and accessioning, Cataloguing, Locations and movement, Media and publishing, Object exit), that drill down to a list, then a record, in light or dark mode, with help on every screen. Three roles: User, Admin and Staff (roster only).
4. **Architecture:** one container running SvelteKit, an Astro site builder, PostgreSQL and automatic HTTPS, with all state in one `/data` folder, passwordless email sign in through Better Auth, and image derivatives generated in the background.
5. **Outputs:** a static public website built with Astro on request and an optional read only API, both switched off at install and showing only Public records, plus CSV import and export and a JSON export and import of full records.

The sections below give the detail for each choice, then the roadmap and the decision log.

## Situation, complication, question

**Situation.** Small collections, such as council heritage collections, local historical societies, regional galleries and private collectors, still hold real cultural assets and have the same basic duties as large museums: know what you hold, where it is, how you got it, and what you may share.

**Complication.** The systems built for this are designed for large institutions. They are expensive, have hundreds of fields, and assume trained registrars. Many small operators fall back on spreadsheets, which lose provenance, location history and image rights, and cannot publish a website.

**Question.** What is the smallest system that lets a volunteer or a one person team work the way Spectrum 5.1 describes, keep good records, and publish their collection online, without IT staff?

**Answer.** A focused, free, open source app that does five procedures well, hides everything else, and generates the public website from the same records. The rest of this document sets out that design.

## 1. Scope: five Spectrum procedures, simplified

Version 1 covers the five procedures every small collection uses weekly; the other four wait until users ask for them. [Spectrum 5.1](https://collectionstrust.org.uk/spectrum/) lists nine [primary procedures](https://collectionstrust.org.uk/spectrum/primary-procedures/). Spectrum is © Collections Trust under its own licence (not Creative Commons): free to download for non commercial use, with commercial use licensed through the Spectrum Partners scheme and derivative works needing written consent. So Lite's workflows are inspired by Spectrum: the app and its docs name the procedures but never reproduce or adapt the standard's text, never claim to be "Spectrum Compliant" (a claim only Collections Trust can validate), never use the Spectrum or Collections Trust logos, and say "inspired by" rather than "follows". Any paid hosting service is raised with Collections Trust before launch (review of 2026-12-05).

| Spectrum procedure | Release | How Lite simplifies it |
| --- | --- | --- |
| Object entry | v1 | One "Received" form: who brought it, date, reason (potential acquisition, enquiry, loan), receipt number auto generated (`R-000045`, prefix and length configurable). One entry can record several objects that arrived together; they share the receipt number and each gets its own object number. |
| Acquisition and accessioning | v1 | One "Accession" action: method (donation, purchase, bequest, field collection, transfer), source, date, approval note, transfer of title confirmed (yes/no plus file). Adds the accession number (Year.Acquisition.Item, for example 2026.3.1) alongside the object number. |
| Location and movement control | v1 | Every object has a current location; moving it writes a history row automatically. Bulk move from a list. |
| Cataloguing | v1 | A short core record (see Data model) plus optional extra fields grouped under "More detail". |
| Object exit | v1 | One "Exit" action: return to owner, deaccession and disposal, or loan out (record only). Keeps the record, marks it inactive. |
| Inventory | v1.2 (built) | A simple stocktake for a location and its sub-locations: scan labels with a phone camera (offline first) or tick a list, several people at once, then a report of found, missing and misplaced objects with CSV and PDF export. See Stocktake below. |
| Loans in / Loans out | v1.1 (built) | One Loan record for lending (out) or borrowing (in) many objects, with a reusable contact, five simple statuses, automatic moves to and from an "On loan" location, documents, a printable agreement and weekly due date reminders. See Loans in and out below. |
| Documentation planning | Out of app | Covered by a short guide in the docs, not software. |

**Object status drives the whole app.** Each object carries one status, changed only through action buttons that record who did it and when:

1. **Received** (Object entry recorded, not yet in the collection)
2. **Under review** (optional, awaiting an acquisition decision)
3. **Accessioned** (formally part of the collection, accession number assigned)
4. **Exited** (returned, disposed of or deaccessioned; record kept read only)
5. **Deleted** (entered in error; only possible for objects never accessioned)

A "Declined" decision at step 2 sends the object to Exit as a return to owner. Records are never physically deleted: Deleted is a status an Admin sets, which hides the object from lists, counts and searches, and an Admin can restore it. Accessioned objects can never be Deleted; they leave the collection only through Exit.

## 2. Data model: twenty-three tables, five hard rules

The model stays small enough to explain on one page: twenty-three application tables built around `object`, with five rules the database itself enforces. The full specification, matching the code column by column (tables, relationships, statuses, visibility, public views, files on disk and migrations 0000 to 0009), is in [data-model.md](data-model.md).

**Hard rules**

1. Every object has exactly one current location (NOT NULL foreign key). New objects default to an "Intake" location the user can rename.
2. An object has at most one primary media item (partial unique index on `object_id` where `is_primary`). The first upload becomes primary automatically.
3. Every object gets a permanent object number at onboarding that never changes. A separate, unique accession number is added only when the object is accessioned, and Accessioned status requires one.
4. Nothing is physically deleted. Objects, media, stories, attachments, locations, parties, groups, loans and users are retired by status or an active flag, and the app's database role has no DELETE permission on these tables.
5. Every Restricted object, media item, story or attachment has a reason from the pick list (check constraint), and location codes are unique ignoring case.

**Core tables**

| Table | Purpose | Key fields |
| --- | --- | --- |
| `object` | One collection item or assembly, through its whole life | id, object\_number, accession\_number (nullable, unique), accession\_sort\_key, status, title, description, object type, materials, subject tags, maker, date\_made (free text plus sortable year range), dimensions (mm) and weight (g), credit\_line, inscription, condition, condition\_note, condition\_date, parent\_id, collection\_group\_id, current\_location\_id, visibility and restricted reason, user\_fields (values of the Admin defined user fields, keyed by field id; definitions in a `user_field` table); Object entry fields (receipt number, entry date, reason, source); decision and acquisition fields; exit fields; import batch; created and updated by and at |
| `collection_group` | A collection received as a whole, such as a pottery collection | id, name, description, source party, acquisition reference, visibility, active |
| `location` | User defined tree of places | id, parent\_id, code (short, unique, used in CSV files and on labels), name, kind (Site, Building, Room, Display, Storage, Unit), sort\_order, is\_public\_display, active |
| `movement` | Location history, written automatically | object\_id, from\_location\_id, to\_location\_id, moved\_at, moved\_by, reason |
| `procedure_event` | Spectrum actions | object\_id, type (entry, review, approve, decline, accession, accession number change, exit start, exit cancel, exit, exit reverse, delete, restore, import, import undo), date, user, notes, details |
| `party` | People and organisations (Contacts): donors, owners, lenders and borrowers | id, name, kind (person, organisation, unknown), contact details (staff only), notes, active |
| `media` | Images, audio and video for an object | id, object\_id, kind (image, audio, video), original\_path, mime, size, checksum, width, height, is\_primary, sort\_order, caption, alt\_text, visibility (inherited from the object at upload) and restricted reason, rights\_id, derivatives and their status, active |
| `rights` | Reusable rights statements | id, label, licence\_code (for example CC BY 4.0), url, holder, notes |
| `valuation` | Valuations per object, staff only | object\_id, amount, currency, date, type (insurance, market, replacement, other), valuer, notes, active |
| `lookup` | All Admin managed pick lists | list (object type, material, condition, hazard, restricted reason, exit reason, acquisition method, entry reason), label, note (hazard handling note), sort\_order, active |
| `audit_log` | Full change history | user, time, table, record id, action, changed fields (before and after) |
| `user` | Staff | id, first\_name, last\_name, email (unique, used to sign in), role (Admin, User), active; Better Auth keeps sessions and codes in its own tables |
| `setting` | App configuration, one JSON value per group | branding, regional defaults and upload limit, numbering, feature switches, SMTP, media sizes, record defaults, default licence, website text and layout, current and previous site build |
| `attachment` | Documents linked to an object or to a loan (zero to many), separate from media | id, object\_id or loan\_id (exactly one), title, description, original\_filename, path, mime, size, checksum, preview\_path, preview\_status, page\_count, sort\_order, visibility and restricted reason, uploaded by and at, active |
| `story` | Narratives about an object (zero to many), for engagement | id, object\_id, title, body (Markdown), storyteller or credit, source note (staff only), featured media\_id (optional), sort\_order, visibility and restricted reason, created and updated by and at, active |
| `site_build` | One row per Publish website run | status, trigger (manual, auto, rollback), folder, who and when, object, image and page counts, size, error, log |
| `import_batch` | One uploaded CSV file with its dry run and result | status, filename, mode (received or accessioned), row counts, column mapping, parsed rows, error, imported and undone by and at |
| `loan` | One loan out (lending) or loan in (borrowing) | id, loan\_number, direction (out, in), status (requested, agreed, active, returned, closed, cancelled), party\_id (borrower or lender), purpose, venue, start\_date, due\_date, status dates, insurance value and currency, credit\_line, conditions, notes |
| `loan_object` | The objects on a loan | loan\_id, object\_id, previous\_location\_id (where a loaned out object goes back to), note, active |

Better Auth keeps sessions and one time codes in its own `session`, `account` and `verification` tables, and background jobs use pg-boss tables in a separate `pgboss` schema; neither holds collection data.

**Numbering: two numbers, one permanent.** Status, not the number, shows where an object is in its life.

| Number | When assigned | Format | Changes? |
| --- | --- | --- | --- |
| Object number | When the object is first received in Onboarding | Auto incrementing, for example `OBJ-000123` (prefix configurable in Settings) | Never. Used in URLs, the API, labels and movement history. |
| Accession number | When the Accession action is completed | Year.Acquisition.Item, for example `2026.3.1`; assembly parts add a letter, `2026.3.1a` | Only by an Admin correction, which is logged. |

When accessioning, the app suggests the next number: a new acquisition gets the next acquisition number for the year, and every item from that acquisition shares it. Objects never accessioned keep their object number and have no accession number. CSV import keeps legacy accession numbers exactly as supplied and assigns a new object number to every row. A hidden sort key makes `2026.3.10` sort after `2026.3.9`.

**Collection groups.** When a museum receives a whole collection, such as a pottery collection, its objects are linked to one collection group. Accessioning several objects from one acquisition offers to create the group, and the group shares the acquisition part of the accession numbers (2026.3.1, 2026.3.2 and so on). Groups can be browsed in the staff app and, when Public, get their own page on the website. Each group has its own edit page in Collections with its details and a table of its objects: **Add objects** opens a picker that searches by object number, accession number or title and adds several at once, and **Remove from collection** takes the selected rows out of the group. An object belongs to at most one group, so adding an object that is already in another group moves it, and the picker says so before anything changes. Parts always go with their whole: adding or removing an assembly, here or with the bulk action in Objects, also adds or removes all its parts, so an assembly is never split across groups. Removing only clears the object's group; the object is never deleted. Exited and deleted objects cannot be added or removed, and a retired group must be restored before objects are added. Other kinds of grouping, such as themes or exhibitions, will be designed later.

**Assemblies.** An object with children is an assembly (for example a tea set and its cups). Children inherit the parent's location by default but may be moved separately, and the UI shows a tree with drag to reorder. A recursive query on `parent_id` is enough at this scale.

**Pick lists and condition.** Admins maintain pick lists in Settings, Lists: add, rename, reorder or retire values, and retired values stay on old records. Condition labels come from this list, seeded with Good, Fair and Poor. Subject tags are free text typed by Users, with suggestions from tags already in use.

**User fields.** Admins add as many extra fields as they need in Settings, User fields (the Team, 10 December 2026; this replaced three fixed text and two fixed date custom fields, whose values moved across). Each field has a name, a description shown under it on the edit form, a data type (text, long text, number, date, Yes/No, pick list with Admin typed choices, or web link), a Required switch (enforced on the staff edit form, not on imports), the record it belongs to (objects, collections or stories (stories added by the Team, 10 December 2026), built so loans or contacts can follow) and the page section it sits in (objects: Core record, Size, Condition, More fields, How it came in, Staff notes; collections: Details, More fields; stories: Details, More fields). Separate switches put it on the website and in the open API; Restricted makes it Admins only and keeps it off both whatever the switches say. The system gives each field a permanent id (UF-0001) used as its key in JSON and the API, so renaming never breaks a file or client; in CSV the column is headed by the field name and the id also matches. Admins order fields within a section, and retire rather than delete them (values are kept). The data type is fixed once any record holds a value. User fields are in CSV and JSON import and export (restricted ones for Admins only) and in the change history.

**Valuations.** Any number per object; the latest shows on the record page to signed in staff. Valuations never appear on the website or API, whatever the object's visibility.

**Attachments.** An object can have any number of attachments (zero to many), such as deeds of gift, receipts, condition reports, letters or research notes. They are kept separate from media: they never become the primary image and are not resized, but they are stored the same way, as files in the `/data/media` volume with only their details in the database. PDFs get a first page thumbnail and open in a built in viewer; other file types (for example Word or spreadsheets) show an icon and download. Attachments are Private by default and can be made Public to offer them on the website.

**Stories.** An object can have any number of stories: narratives, memories, oral history notes or research that add to its record and help engage visitors. Stories are written in a simple rich text editor in the staff app (headings, bold, italics, lists, links and quotes), built on Tiptap to fit the shadcn-svelte look. The body is saved as Markdown, which is portable for export and the API, and the website renders it to sanitised HTML. Each story has a title, an optional storyteller or credit line (for example "As told by the donor's granddaughter"), an optional featured image chosen from the object's media, and the same Public, Private or Restricted setting as other records, Private by default.

**Stories page** (the Team, 5 December 2026). Stories has its own item in the side menu (below Media) and its own dashboard card, so staff can manage stories without opening each object. The page lists every story in a sortable, filterable table (object, object title, story title and text, storyteller, visibility, last changed), with a Show retired switch. **Add story** opens a side sheet that first asks for the object (search by object number, accession number or title; Deleted and Exited objects are left out) and then takes the same fields as the record's Stories tab. Edit and Retire work the same way; the object a story belongs to cannot be changed, and retired stories can be restored (logical delete only). Both roles can use it. Stories can be selected with checkboxes (selection kept across pages and filters) for bulk actions, each confirmed in a dialog: Change visibility, Retire and, with Show retired on, Restore; read only objects and stories already in that state are skipped, at most 1,000 at a time (the Team, 5 December 2026).

**Import stories** (the Team, 5 December 2026). A JSON file of stories (`"format": "collection-mgr-lite.stories", "version": 1`, JSON Schema at `app/collection-mgr/src/lib/stories-json.schema.json`, explained in `docs/stories-json.md`, downloadable from the page) adds stories to objects already in the collection, from the Stories page or the Objects Import menu, for both roles. Each story names its object by object number, or by accession number when there is none; one unknown, Deleted or Exited object holds back the whole file. A story with an id, or with the same title (ignoring case) as one the object already has, updates that story, so loading a file twice changes nothing; any other story is added after the object's others. An optional objectTitle is checked and a mismatch is a warning. The usual dry run comes first, the import runs in one transaction (up to 5,000 stories or 20 MB), and Undo retires added stories and puts changed ones back. The objects themselves never change.

**Visibility is one setting, not three flags.** Each object, media item, attachment, story and collection group has one of:

- **Public:** shown on the website and API (when those features are switched on).
- **Private:** staff only (the default for new records).
- **Restricted:** staff only, with a reason from the pick list shown as a warning banner (for example culturally sensitive, donor condition, privacy, security).

New media takes the object's visibility when it is uploaded (a Public object's new photos are Public, a Restricted object's keep its reason); it can then be changed per item. Attachments and stories always start Private. A media item is only published when both it and its object are Public. A child of an assembly is only published when its parent is Public. Stories and attachments follow the same rule: they are only published when both they and their object are Public.

**Rights.** Rights statements are picked from a short list seeded with the six Creative Commons licences, CC0, Public Domain Mark, "All rights reserved" and "Copyright undetermined". Rights attach to media; object descriptions take a site wide default licence. The website prints the licence and attribution under every image.

**Privacy and Australian context (assumption).** Party contact details and valuations are staff only and never reach the website, API or public exports, consistent with the Australian Privacy Principles and the state privacy laws that apply to councils. Defaults use metric units, YYYY-MM-DD dates, the Australia/Sydney time zone and AUD, and the Restricted reasons include "Aboriginal and Torres Strait Islander cultural material" with an optional community consultation note, reflecting Indigenous Cultural and Intellectual Property (ICIP) practice. Every one of these defaults can be changed by an Admin in Settings; none is hard coded.

## 3. UX: six cards, three levels deep

The dashboard shows six cards, one for each stage of the simplified Spectrum workflow, and every task is at most three clicks away: Card, List, Record. Each card shows a count, the items needing attention, and one primary button. Stories belong to no single stage, so their card (story count, objects with stories, stories on the website, Public stories whose object is not Public) sits below the six stage cards beside Recent activity, keeping the two rows of three (the Team asked for the card, 5 December 2026). The counts are worked out at most once a minute (configurable in Settings, Defaults), so on a large collection the dashboard opens quickly; a change can take up to a minute to show.

| Card | Headline count | Needs attention | Primary button | Drill down list |
| --- | --- | --- | --- | --- |
| Object entry | Objects Received or Under review | Received more than 30 days ago with no decision | Record a new entry | Intake queue with Received and Under review tabs; Approve and Decline buttons; CSV import |
| Acquisition and accessioning | Objects approved and waiting for an accession number | Approved objects with no accession number or no acquisition paperwork attached | Accession objects | Waiting list with proposed Year.Acquisition.Item numbers; bulk Accession |
| Cataloguing | Accessioned objects | No primary image, incomplete core record | Find an object | Searchable list, filters by location, type, visibility and collection group; tree view for assemblies; bulk actions |
| Locations and movement | Locations in use | Objects still in the default Intake location | Move objects | Location tree with object counts; click a location to see its contents; recent moves |
| Media and publishing | Public objects on the website | Public objects with no image or no rights statement; website changes not yet published | Publish site | Media library, rights, website preview, API settings |
| Object exit | Exits in progress | Exits started but not completed | Start an exit | Exits in progress and completed, with reason (return, disposal, transfer) |

**Record page.** One page per object with tabs: Summary (core fields, condition, user fields in the cards an Admin chose, collection group and primary image), Media (upload, drag to reorder, star to set primary), Location (current place, Move button, history), History (procedure events and the full change log), Attachments (documents with PDF preview), Stories, Valuations, and Parts (child objects, only shown for assemblies).

**Lists, bulk actions and printing.** Every list supports search, filters and selecting many rows to change visibility, location or collection group in one step. Every object record has a print friendly view, and any list can be exported to CSV.

**Barcode labels.** Every object has a Code 128 barcode made from its permanent object number (for example `OBJ-000016`), shown on the record's Summary tab. **Print label** on the record, **Print labels** for a selection on the Objects page, or **Print labels** for every object matching the Objects filters (up to 2000) opens a print page that lays labels out on a chosen label sheet: the title (cut short to fit), the barcode, the object number and, once accessioned, the accession number. Staff can skip labels already used on a part used sheet and print several copies of each. Built in sheets are A4 Avery L7160, L7159, L7161, L7163, L7651 and L7656 (with their J inkjet twins) and US Letter 5160 and 5163. In Settings, Labels an Admin chooses which sheets staff see, the default sheet, whether the title and accession number start switched on, one sheet of their own with its measurements, and a printer adjustment in millimetres. Beside the barcode, the record and the labels show a QR code holding the address of the object's page on the public website (the address in Settings, Website, or the server's own address when that is blank, plus `/objects/<object number>/`). The address is permanent, so QR codes are always printed: the record and the print page say when a link will not open yet because the website is off or the object is not Accessioned and Public. QR codes are left off labels under 18 mm high, and an Admin chooses in Settings, Labels whether labels start with the QR code on. Typing or scanning an exact object number into the search box opens that record. Each print is written to the audit log.

**Simplicity rules for the UI**

- Plain language labels ("Receive", "Accept into collection", "Move", "Remove from collection"), with the Spectrum term in small text beneath.
- Show the core 10 to 12 fields; everything else sits behind a "More detail" toggle.
- One visibility switch per record with three options, shown as a coloured badge everywhere (green Public, grey Private, amber Restricted).
- Global search box in the header, matching number, title, maker and description.
- shadcn-svelte components only: Card, Table, Dialog, Sheet for edit panels, Tabs, Badge, Command for search, Sonner for toasts. Keyboard accessible and aiming for WCAG 2.2 AA.
- Every table uses the shadcn-svelte Data Table pattern (TanStack Table): click a column heading to sort, a funnel in the heading to filter that column (text, a pick list, or a From and To date range for date columns), a Columns menu to hide columns and a rows per page choice. Each table remembers its view (sort, filters, hidden columns, rows per page) for each person in their browser, and Reset view returns to the usual order. Long lists (Objects, Object entry, Accessioning, Exits, Movement) sort, filter and page on the server through the address, so CSV export and label printing follow the same filters; short lists sort and filter in the browser.
- Three roles. User: all object management (onboarding, accessioning, cataloguing, moving objects between existing locations, media, valuations, CSV import and export). Admin: everything a User can do, plus Settings (branding, feature switches, email, numbering, media sizes), managing the location tree (Locations sits in the Admin section of the menu), user management, backups and Admin corrections such as changing an accession number. Admins add users in Settings, Users by entering first name, last name, email and role (Admin, User or Staff) and, for Users and Staff, the Manage Roster tick; the new user gets an invitation email and signs in with a one time code. Admins can change a user's role or deactivate them, with two safeguards against lockout: an Admin cannot deactivate their own account or remove their own Admin role, and the last active Admin cannot be deactivated or given another role. Inactive users cannot sign in, but their name stays on everything they recorded. Users appear everywhere (history, movements, audit trail) by first and last name. Staff (added with the staff roster, the Team, 5 December 2026) see only the roster, roster messages, their own profile, help and About; a deny by default check in the request guard refuses every other staff page and endpoint, and Staff open the app on the Roster. A read only role can be added later if needed.
- **User profiles.** Every user has a profile: a profile picture (uploaded, cropped to a square by sharp at the size set in Settings, Media sizes, metadata stripped, stored under `/data/media/avatars`; initials show when there is none), a job role (free text such as Volunteer guide, separate from the Admin or User permission role) and a short bio. Everyone edits their own profile, including their first and last name, from **Profile** in the avatar menu at the top right; email and role stay with Admins. Admins edit anyone's profile in Settings, Users. The header avatar shows the picture. Profiles are staff only: never on the website or in the open API.

**Branding: one Settings page brands both the staff app and the website.** An Admin uploads and picks everything in Settings, Branding, with a live preview. There are no code changes: the staff app updates at once, and the website picks up the change at its next publish, when the settings are written into the Astro site configuration.

| Setting | Staff app | Public website |
| --- | --- | --- |
| Organisation name | Header, next to the logo; browser tab title | Site title, header and footer |
| Logo (light and dark versions; SVG or PNG) | Top left corner of the header | Header; favicon generated from it |
| Header background colour | Applied to the app header | Applied to the site header (can be set separately) |
| Accent colour | Buttons, links, focus rings | Buttons, links, highlights |
| Footer text | Not shown | Footer, for example an Acknowledgement of Country |

Colours are stored as theme tokens and injected as CSS variables at request time, matching the variables shadcn-svelte already uses, so every component picks up the brand automatically. Header text colour (light or dark) is chosen automatically for contrast, and the preview warns if a chosen colour fails WCAG AA contrast in either mode.

**Light and dark mode.** Both the staff app and the website follow the device setting by default, with a toggle (Light, Dark, System) remembered per user. The org's colours get a dark mode variant generated automatically, which an Admin can override. A second logo upload is used in dark mode when supplied.

**Folding cards.** Each detail card on an object's Summary tab (Core record, Condition, More fields, How it came in, Staff notes) folds away when its title is pressed, and each dashboard stage card has an arrow that hides its rows while keeping the stage name, headline count and link. The dashboard's Recent activity list folds away from its title in the same way. Cards start open; which ones a person folded is remembered per user in that browser (a long lived cookie, so a folded card is drawn folded straight away). Print record always prints every card in full.

**Side menu.** The side menu lists Dashboard, Objects, Media (a top level item directly below Objects), Stories (below Media, the Team, 5 December 2026), Collections, Stocktake, Loans, Contacts, Website and Help, then an Administration section for Admins (Locations, Users, Settings) and About and licence at the foot. The stage pages Object entry, Accessioning, Movement and Exits are not in the menu: staff reach them from the link on each dashboard stage card, and Dashboard stays highlighted while they are open (the Team, 2026-12-05).

**Responsive layout, mobile first.** One codebase serves every screen size using Tailwind breakpoints:

| Screen | Navigation | Dashboard | Lists | Editing |
| --- | --- | --- | --- | --- |
| Phone (under 768 px) | Header with menu button; key actions in a bottom bar | Cards stacked, one column | Tables become tappable card rows | Full screen sheets; camera upload to photograph an object at intake |
| Tablet (768 to 1279 px) | Collapsible side menu | Two column card grid | Tables with fewer columns | Side sheets |
| Desktop (1280 px and up) | Fixed side menu | Three column grid (two rows of three cards) | Full tables with column choice | Side sheets and inline edit |

Touch targets are at least 44 px, and every screen is tested at 360, 768 and 1280 px wide in both light and dark mode before release.

**Installable as a web app.** The staff app can be installed on a phone, tablet or computer (Add to Home Screen, or Install in Chrome and Edge) and then opens in its own window with the organisation's icon. A web app manifest at `/admin/branding/manifest.webmanifest` is built from Settings, Branding: the organisation name under the icon, the organisation and app names in window titles, the header colour for the window, and icons made with sharp from the light mode logo on white (or the app's box symbol on the header colour until a logo is uploaded), including maskable and Apple touch sizes. The one service worker (also used by stocktake) makes the app installable, never caches staff pages or their data, and shows a short offline notice when the server cannot be reached. Installing needs a secure (HTTPS) address, which every production installation has (4 December 2026).

**In app help: every card and screen explains itself, and help ships with the feature.** Help is written for the person doing the job, in plain language, and appears in four places:

| Where | What it shows | Example |
| --- | --- | --- |
| "?" button on every card and page | A side panel with that topic: what it is for, the steps, tips, and the Spectrum procedure it maps to | Object entry: "Receiving an object" in five steps |
| First visit intro | A short dismissible banner the first time a user opens a card; can be reshown with Show intro tips again in the Help Centre (everyone) or Settings, Features (Admins) | "This is where new arrivals wait until you accept them into the collection." |
| Empty states | When a list is empty, a sentence on what goes here and the button to start | "No locations yet. Start with your building, then add rooms and shelves." |
| Field hints | One line under or beside fields that need explaining | Accession number: "Year.Acquisition.Item, suggested for you" |

A Help Centre page lists every topic with search, and also covers getting started, a glossary of Spectrum terms, and an Admin guide (branding, features, users, backups). An About page (linked from the Help Centre and the foot of the menu) shows the version, "© 2026 The Collection Mgr - Lite Team", a plain English summary of the AGPL-3.0-only licence, a note that each organisation's collection data and images are not covered by it, and a Source code link (AGPL section 13). The Source code address is set in Settings, Licences and rights, so anyone running a changed version can point it at their own copy.

**How help stays maintained**

1. Help topics are Markdown files in the repository (`app/collection-mgr/src/help/en/<topic>.md`), versioned with the code, so help changes travel in the same commit as the feature.
2. Every page and card declares its help topic id. An automated test fails the build if a declared topic has no file, or a topic file is orphaned.
3. The project's definition of done for any user facing change, written in CLAUDE.md, includes updating its help topic, empty state and field hints in the same commit. Community pull requests use a template with a "Help updated" checkbox (the Team, 13 December 2026).
4. Help topics sit in a language folder (`en`), so they can be translated later. UI labels are not yet in translation files.
5. Once releases are tagged, each release's notes will link to the help topics that changed, so users can see what is new.

## 4. Architecture: one container, one data folder

Ship one Docker image that runs the SvelteKit server, PostgreSQL and automatic HTTPS together, with all state in one mounted `/data` folder, so a non technical host can install it with one command and back it up by copying one folder. Inside it, `/data/db` (the database) and `/data/media` (all files) are what matter for a backup; `/data/site` holds the generated public website and can always be rebuilt; `/data/site-templates` holds optional template overrides; `/data/caddy`, `/data/secrets` and `/data/backups` hold certificates, generated secrets and automatic pre upgrade backups.

**Components inside the container**

- **SvelteKit (Node adapter):** the staff app under `/admin` and the API routes under `/api`. The public website is static files built by Astro and served by Caddy, so it works without JavaScript and is search engine friendly.
- **PostgreSQL:** started by the container's entrypoint script alongside Node and Caddy. If `DATABASE_URL` points elsewhere, the bundled database stays off, which suits shared hosting with a managed database. The bundled database sizes its memory from the container's memory limit at each start (a quarter for shared buffers, 60% as the cache size hint, 16 MB per sort, JIT compilation off because it slowed these short queries). Each value can be overridden with a `PG_` environment variable, because it is needed before the app and its Settings exist (see `docs/install.md`).
- **Drizzle ORM and migrations:** schema in TypeScript, migrations run automatically at start up.
- **Job queue in PostgreSQL:** a Postgres backed queue (for example pg-boss) runs image derivatives, PDF attachment previews, CSV imports and site rebuilds in the background. No Redis needed.
- **Image processing with sharp (libvips):** fast, low memory, handles JPEG, PNG, TIFF, WebP and AVIF. How many images are processed at once is set in Settings, Media sizes (Images made at the same time, 1 at install). Website builds hard link Public image sizes from the media folder instead of copying them, so a published build costs almost no extra disk (sizes are always written to a new file and renamed, never changed in place).
- **Auth:** Better Auth with its Email OTP plugin: users sign in with a one time code emailed to them, with no passwords to manage. Sessions live in PostgreSQL. No external identity provider required.

**Repository and public site build.** All code lives under the `/app` folder of one repository: `/app/collection-mgr` (the SvelteKit staff app and API) and `/app/website` (the Astro public site), with shared code in `/app/packages` (`db` for the Drizzle schema, migrations, public views and settings registry; a `ui` package for shared Svelte components can be added when both apps need the same component). Both run on the Node already in the container, and the Astro build runs as a background job with no extra service. A separate product website about the app itself lives in `/app/product-site`; it is hosted on its own and is not part of the container.

**Sign in and email.** Because sign in depends on email, SMTP settings are part of first run setup, not an afterthought.

1. **First run wizard:** on first launch the app asks for the organisation name, the first Admin's email, and SMTP details, then sends a test email before finishing.
2. **Settings, Email (Admin only):** host, port, security (STARTTLS or SSL/TLS), username, password, from name and from address, plus a "Send test email" button. The SMTP password is encrypted at rest with a key supplied as an environment variable, and never shown again after saving.
3. **Signing in:** the user enters their email, receives a 6 digit code valid for a few minutes, and enters it. Only emails of users an Admin has added can sign in; there is no self registration. Each code works once and stops after 5 wrong tries. The sign in form also limits how many codes one email and one device address can ask for in a counting period, and pauses an email after too many wrong codes in a row; an Admin sets these and lifts pauses in **Settings, Sign in security** (the Team, 5 December 2026, after the security review). The sign in library's own web endpoints are closed: the app signs people in on the server only.
4. **Recovery:** if email breaks and no one can sign in, a documented command inside the container prints a one time Admin sign in code to the console, so a self hoster is never locked out.

**Security hardening (the Team, 5 December 2026).** The security review in `docs/SECURITY-REVIEW.md` led to these standing design choices: the staff app sends a Content Security Policy with a fresh nonce on each page, and every public website page carries a policy listing the hashes of the site's own scripts (taken from the templates, never from built pages); Caddy adds HSTS over HTTPS and security headers on every response, and runs as an unprivileged user; requests from people who are not signed in may carry at most 1 MB; a restore loads the database with a role that has no special powers, and brings back website template overrides only from backups made by the same installation; the site builder gets only the environment it needs, never the app's secrets; and the open API accepts keys in the `X-API-Key` header only.

The same SMTP settings send user invitations and the optional weekly reminder about objects waiting in Object entry for over 30 days (see Feature switches).

**Media pipeline.** Media files are never stored in the database: they live as ordinary files in the `/data/media` folder, a mounted Docker volume, so they survive container upgrades and rebuilds, and the database holds only each file's path, checksum and metadata. On upload the original is stored untouched under a content hash path and its checksum recorded. A job then generates the derivatives defined in settings. Default sizes:

| Derivative | Long edge (px) | Format | Used for |
| --- | --- | --- | --- |
| thumb | 200 | WebP | Lists and grids |
| medium | 800 | WebP | Record page and website detail |
| large | 2000 | WebP | Website zoom and download |
| original | unchanged | as uploaded | Staff download only, never public unless allowed in settings |

Changing the size settings offers a "Regenerate all" button. EXIF location data is stripped from public derivatives by default.

**Operations**

- Health check endpoint, structured logs to stdout.
- Backups (Settings, Backups, Admin only): a nightly `pg_dump` into `/data/backups` at an hour the Admin chooses, kept 14 days by default (both configurable, on at install); "Back up database now"; and "Download full backup", a zip streamed to the browser with the database dump, all media and template overrides. The database is also dumped automatically before each upgrade.
- Restore: an Admin picks a backup on the server (or uploads one) and types RESTORE. The app writes a request and restarts; the container start up script dumps the current database to a safety file, loads the backup, swaps in its media for a full backup, and puts the old data back if anything fails. The result shows on the Backups page. `cml-restore <file>` does the same from the command line for large files.
- Environment variables only for secrets and URLs. Every other default in this plan (units, date format, week start, time zone, currency, numbering, media sizes, upload limit, pick lists, default licence, feature switches, branding) is configurable by an Admin in the Settings screen.
- Public demo server (the Team, 7 December 2026): container settings `DEMO_MODE` and `DEMO_USER_EMAIL` add a **Try the demo** button that signs visitors in to one shared account without email. A demo sends no email, closes Settings, Backups, makes Settings, Email, Users and Sign in security read only, and shows a banner. The data is put back to a saved starting copy every night by a script outside the app (`deploy/demo`). See ADR 0016.
- Multi tenant hosting on a shared server is achieved by running one container per collection behind a reverse proxy (Caddy or Traefik), not by building tenancy into the app. This keeps the code simple and each collection's data separate.

**HTTPS, search, uploads and upgrades**

- **Automatic HTTPS:** a built in Caddy web server obtains and renews free Let's Encrypt certificates once the organisation points its domain at the server. It can be switched off when the container sits behind an existing proxy, such as on a shared server.
- **Search:** PostgreSQL full text search plus trigram matching (pg\_trgm) for partial numbers and misspellings. Nothing extra to install.
- **Uploads:** images, PDFs and other documents (such as deeds of gift), audio and video, up to a configurable limit (default 100 MB per file). Documents go into an object's Attachments rather than its media. PDFs get a first page thumbnail rendered with poppler (bundled in the container) and open in a built in pdf.js viewer on desktop, tablet and phone; other documents are stored as uploaded with a file icon. Videos get a poster frame taken with ffmpeg one second in (the first frame for very short clips), which then goes through the normal image sizes and shows as the video's picture in the staff app. Audio and video files themselves are stored as uploaded, with no conversion.
- **Upgrades:** pull the new image and restart. The app takes an automatic database backup before running migrations, and refuses to start a downgrade.
- **Change history:** every create, edit and status change writes an `audit_log` row, shown on the record's History tab.

## 5. Outputs: website, API and CSV import share one publishing rule

The website and API both read through a single "public view" of the data, so the rule "only Public objects with Public media" is written once and cannot drift between them.

**Feature switches.** Optional features are turned on and off by an Admin with no restart. Each switch sits at the top of the settings page for its feature: Public website, Auto publish and Built site download in Settings, Website; Open API in Settings, Open API; Staff roster in Settings, Roster; Messages in Settings, Messages. Settings, Features keeps the rest, such as the weekly email reminders. The values are still stored together in the `features` settings group. The Media and publishing card shows which are on.

| Feature | Default at install | When switched off |
| --- | --- | --- |
| Public website | Off | Public pages return "not found"; the site root goes to the staff sign in page. Visibility settings are kept, ready for when it is turned on. |
| Open API | Off | All `/api/v1` routes return "not found" and the API documentation is hidden. |
| Download built site | Off | The download button is hidden. |
| Email reminders for waiting objects | On | No reminder emails are sent. When on, every active Admin gets one email a week (Monday 8 am by default, in the Regional time zone) listing objects waiting in Object entry for more than 30 days and, unless turned off in Settings, Loans, loans due back within 30 days or overdue, with links to them; nothing is sent when there is nothing to list. The day, hour and both thresholds are configurable. Needs working SMTP settings. |

The public switches only control what is exposed publicly, and the reminder switch only controls email; staff features (objects, media, CSV import and export) are always available. Starting with everything public switched off means nothing is published until the organisation decides it is ready.

**Public collections website (static, built with Astro)**

The public website is a static site generated by Astro from Public records, so visitors never touch the database.

1. **Publish:** a User or Admin clicks "Publish website" on the Media and publishing card, and a background job runs the Astro build inside the container.
2. **Build:** the build reads only the public view (Public objects, media, attachments, stories and collection groups) and copies only Public image derivatives, so private files never reach the site.
3. **Switch over:** the build writes to a new folder under `/data/site` and goes live in one step when complete. The previous build is kept for one click rollback.
4. **Serve:** Caddy serves `/data/site` at the site root and passes `/admin` (the staff app), `/_app` (the staff app's code files) and `/api` to SvelteKit.
5. **Stay current:** the card shows "Website out of date: N changes since last publish". An optional auto publish, off by default and configurable in Settings, can rebuild nightly (at an hour set in Settings, Website) or a set number of minutes after the last change.
6. **What goes on the site:** only Accessioned objects that are Public, and whose whole assembly (every parent) is also Public. Objects still in Object entry, exited or deleted never appear.
7. **Preview and settings:** staff can preview the current build at `/admin/website/preview/` even while the Public website switch is off. The Public website, Auto publish and Built site download switches sit at the top of Settings, Website, above the site text (tagline, introduction, About page, featured count) and layout options.

**Templates and style configuration**

- Page templates are Astro components shipped with the app: home (featured objects), browse with filters (object type, material, subject tag, maker, date range, collection group, location on display), object detail (images, description, licence, credit line, user fields marked for the website (beside the matching facts), published stories, public attachments, "currently on display at" when the location is public), collection group pages, a Stories page, search, and an About page edited in Settings.
- Style comes from configuration, not code. At each build the app writes the Branding settings (name, logos, header and accent colours, fonts, footer text, light and dark variants) and layout options (for example the starting list view and image position on object pages) into the Astro site configuration as theme tokens and CSS variables.
- Developers or advanced self hosters can override any template by placing their own Astro files in a mounted `/data/site-templates` folder. Non technical users only ever use Settings.
- Search and filters run in the visitor's browser with Pagefind, which indexes the site at build time. The Objects list and collection pages are paged static pages (Objects per page in Settings, Website, 48 at install), so the site stays light on phones at any size. Searching or filtering the Objects list uses a second, small Pagefind index of Public objects (`/pagefind-objects/`, made from the same snapshot) and shows matches a page at a time (capacity work, 4 December 2026).
- Story search (the Team, 5 December 2026): the Stories page is paged like the Objects list and has its own search and filters (words in the story, title or storyteller; object type; collection), using a third Pagefind index of Public stories (`/pagefind-stories/`, made from the same snapshot at publish). The search and filter box on the Objects and Stories lists folds away; open at first, remembered in the visitor's browser, and the folded heading says how many filters are in use.
- List views (the Team, 5 December 2026): the Objects list, collection pages, Stories and Collections each offer a comfortable grid, a compact grid and a table. The visitor's choice is remembered in their browser for each kind of list (local storage, no cookies); **Starting list view** in Settings, Website (comfortable at install) sets the first view.
- Each object page has a stable URL based on its object number, Open Graph tags for sharing, and schema.org markup for search engines.
- "Download built site" gives a zip of the current build for organisations that host it on existing council web space.

**Optional open API**

- Off by default; turned on with the switch at the top of Settings, Open API (see Feature switches above). While off every `/api/v1` address answers 404, including the documentation.
- Read only REST JSON, live (no publishing needed), reading only the public views. Rows are always read live; only the slow counts (the `total` of an objects list and the object counts of collections and locations) are reused for up to 60 seconds (Settings, Defaults, Refresh dashboard and API counts every; 0 counts every time). A keyword search finds candidates through the staff search index and then tests only the public fields, so a word that appears only in a private field never matches: `GET /api/v1/objects` (20 a page, up to 100; `q` search, `type`, `maker`, `collection`, `hasImages`, `updatedSince`, `sort` of accession, updated or title), `GET /api/v1/objects/{number}`, `GET /api/v1/collections`, `GET /api/v1/locations` (public display locations only).
- Each object includes its text licence, its images with a rights statement and addresses for each size, its published stories (as Markdown and as safe HTML) and its public documents. Image and document files are served by the API at `/api/v1/media/{id}/{size}` and `/api/v1/attachments/{id}` through the same public views, so a file that is not public is not found. Originals only when Media sizes allows them.
- An OpenAPI 3.1 description (version 1.1.0 since Dublin Core was added) at `/api/v1/openapi.json` and a short guide for developers at `/api/v1/docs`. Any website may call it from a browser (CORS open, GET only).
- Rate limits per minute, per address (60) and per key (600), both set in Settings, Open API. Optional API keys (shown once, stored hashed, revoked rather than deleted) show who uses the API; "Require a key" limits it to key holders.
- IIIF Presentation 3.0 (built in Phase 3): a manifest per Public object with Public images at `/api/v1/iiif/{number}/manifest` (one canvas per image, using the Large size, with Creative Commons or RightsStatements.org licences in `rights` and other statements as text) and a collection of them at `/api/v1/iiif/collection`. There is no IIIF Image API server, so viewers show the Large image without deep zoom.
- Dublin Core (built 12 December 2026, at the Team's request): every Public object as a Simple Dublin Core record (the 15 DCMI elements) at `/api/v1/dublin-core/{number}`, and a list at `/api/v1/dublin-core` with the same search, filters, `updatedSince` and paging as the objects list. JSON-LD by default; oai_dc XML with `format=xml` or an Accept header asking for XML. Mapping: title from title, creator from maker, subject from tags, description from description and inscription, publisher from the organisation name, date from date made, type from "PhysicalObject" and the object type, format from materials and measurements, identifier from the website page, API address, object number and accession number, relation from the collection, whole, parts and IIIF manifest, rights from the object text licence and credit line. User fields are not mapped. No OAI-PMH endpoint (see ADR 0019); details in `docs/dublin-core.md`.
- Aggregator exports (for example to Trove) are out of scope (the Team, 4 December 2026). Aggregators that can read a REST API, IIIF manifests or Dublin Core records can use the open API instead.

**CSV import**

1. Download a template CSV with the core fields and an example row.
2. Upload the file; the app auto matches column names and lets the user fix any mapping.
3. Choose whether rows come in as Received (onboarding) or Accessioned (existing collection being migrated).
4. Locations are given by their short location code, such as `MAIN-HALL-C3`, and must already exist in the location tree. Nobody, Admin or User, can create locations during an import, so the hierarchy is only ever built in Locations. If any row names a location code that does not exist (or is retired), the dry run lists those rows and the whole batch is rejected: nothing is imported until the file is fixed or an Admin adds the location. Collection groups and pick list values are matched by name and created if missing, and user field columns are matched by field name or id and checked against the field's data type.
5. Optional zip of images (up to 500 MB) matched to rows by file name: an `images` column lists file names separated by semicolons, or, when it is empty, files named after the accession number are used (`1987.12.3.jpg`, then `1987.12.3-2.jpg` and so on). The first match becomes primary. Missing listed files are dry run problems; images matching no row are listed. Images are added after the rows are saved, and a failed image is reported rather than undoing the import.
6. A dry run shows a preview, row level errors and duplicate numbers before anything is saved. The import then runs as a background job, in one transaction, and can be undone as one batch. Undo marks the imported objects Deleted and frees their accession numbers so the file can be fixed and imported again.

CSV export of the whole collection, or of any filtered list, comes in v1 too, so users never feel locked in. **Export CSV** on the Objects page downloads every object matching the current filters (no row limit, in accession number then object number order, streamed), using the import template columns plus object number, status and location name, so a file can go back in. Valuations are left out and each export is written to the audit log.

**JSON export and import** (the Team, 3 December 2026)

1. **Export JSON** (Objects, Export menu) downloads the same objects as Export CSV (current filters, no limit, catalogue order, streamed a chunk at a time) as full records: catalogue fields, location code, name and path, collection, whole and parts, visibility, user fields (keyed by id, with their definitions at the top), entry, acquisition and exit details, media and attachment details (not the files), stories as Markdown, valuations, location history and Spectrum steps. It is a staff copy, so staff notes and valuations are included; contact details never are, only names. Dimensions are millimetres and grams and dates YYYY-MM-DD whatever the display settings. Each export is written to the audit log.
2. The format is versioned (`"format": "collection-mgr-lite.objects", "version": 1`) and described by a JSON Schema in the repository (`app/collection-mgr/src/lib/object-json.schema.json`, explained in `docs/object-json.md`) and downloadable from the Import JSON page.
3. **Import JSON** (Objects, Import menu) reads the same file as an upsert. Objects are matched by object number, then accession number; unmatched objects are added (Accessioned with an accession number, otherwise Received with one shared receipt number). A number that is not in the collection is a problem.
4. Only keys in the file change anything: a missing key leaves the field alone and null clears it. An import may change catalogue fields, collection, location (a move written to the history), visibility, user fields, stories and valuations (the Team, 3 December 2026); files made before user fields import their old custom field values into the user field that replaced each. Status, numbers, parts, media, attachments and history are read only, so Spectrum steps still go through the record page actions. Deleted and Exited objects cannot be changed.
5. The CSV rules apply: locations by code only and never created (one unknown or retired code holds back the whole file), pick list values and collections matched by name and added if missing, contacts matched by name. Parts go with their whole when an assembly moves or changes collection.
6. A dry run lists what changes on each object and any problems by object; the import runs in one transaction (up to 5,000 objects or 50 MB per file). Undo puts every changed field, location, story and valuation back, retires added stories and valuations and marks added objects Deleted.
7. Stories on their own come in through **Import stories**, a separate stories file that names each story's object; see Stories above.

**Object exit**

Exit has two steps so it can be prepared and checked before the object leaves. **Start exit** records the reason (Admin pick list), who it goes to, planned date, who authorised it and a note; the status does not change. **Complete exit** sets the status to Exited; the record stays, read only, and leaves the website and collection counts. An exit in progress can be cancelled, and an Admin can reverse a completed exit with a reason. Parts of an assembly leave and return with their whole. Declined arrivals appear on the Exits page ready to return to their owner.

**Loans in and out (v1.1)**

Loans give a small collection one simple record for lending objects to another organisation (loan out) or borrowing objects (loan in), from first request to final paperwork. Every signed in User and Admin can manage loans; Admins also set the loan defaults in Settings, Loans. The design rests on seven points (the Team, 4 December 2026):

1. **One record, two directions.** A loan has a number (`LO-000001` for loans out, `LI-000001` for loans in; prefixes and digits in Settings, Defaults and numbering), the borrower or lender, purpose (for example an exhibition title), venue, start date, due back date, loan conditions, staff notes, an optional insurance value and, for loans in, the credit line to show with the objects (default "Lent by" and the lender's name, set in Settings, Loans). **Fill from valuations** adds up the objects' latest insurance valuations as a starting figure. Insurance values, like valuations, are staff only.
2. **Reusable contacts.** Borrowers and lenders come from **Contacts**, the same list of people and organisations that holds donors and owners, so one contact can be a donor, a lender and a borrower. The Contacts page lists, adds, edits and retires contacts (name, kind, email, phone, address, notes) and shows each contact's loans. Contact details are staff only.
3. **Simple statuses, no approval step.** Requested, Agreed, Out (or In), Returned and Closed, plus Cancelled for a loan that never goes ahead (only before it goes out or comes in). Any User moves a loan forward with one button; Requested can go straight to Out or In. Each step records its date, who did it and an optional note in the loan's history, and nothing is deleted.
4. **Many objects, parts follow their whole.** A loan covers any number of objects, added or removed while it is Requested or Agreed and fixed once it is Out or In. Adding or removing an assembly adds or removes its parts. Loans out take Accessioned objects that are not exiting and not on another open loan. Loans in record the borrowed objects on the loan: **Record borrowed objects** creates object records in Received status, with the Loan in entry reason, the lender as source and a receipt number. Borrowed objects are kept out of the Object entry queue, its counts and its reminder, because they are not offered to the collection.
5. **Locations move with the loan.** **Mark as out** moves each object (and its parts) to the system **On loan** location and remembers where it was; **Mark as returned** puts each object back where it was, or in one location the person picks. **Mark as in** moves borrowed objects from Intake to the location the person picks, and **Mark as returned** on a loan in sends them back through Object exit (reason Return to owner, going to the lender), so their records stay, read only. Every move writes the normal movement history with the loan number as the reason. The On loan location is created by the app, can be renamed but not retired, and cannot be picked in Move, so only loans put objects there. While an object is out on loan it cannot be moved, exited or added to another loan. Records show an **On loan** or **Borrowed** badge linking to the loan, on the record and in the Objects list.
6. **Paperwork in, agreement out.** Documents such as the signed agreement, condition reports, facility reports and insurance certificates are attached to the loan (the same file types and PDF preview as object attachments), always staff only. **Print agreement** opens a print ready loan agreement: the organisation's name and logo, loan number, both parties with contact details, purpose, venue, dates, the object list (numbers, title, maker, dimensions and condition), insurance value, loan conditions, the standard terms an Admin writes in Settings, Loans, and signature lines for both parties. The browser prints it on paper or saves it as PDF.
7. **Reminders and visibility.** The Loans page flags loans **Due soon** (within 30 days, set in Settings, Loans) and **Overdue**, and the weekly reminder email lists them (on by default, can be turned off in Settings, Loans). Loaned out objects keep their own visibility and stay on the website if Public. Borrowed objects that are Public appear on the website while the loan is In, with the loan's credit line; they leave at the next publish after the return. Loan details, insurance values and contacts are never published.

The Loans page has a tab for each direction with Out (or In) now, Due soon and Overdue counts, and a sortable, filterable table of loans. The six dashboard cards stay as they are. The old workaround of recording a loan out as an exit with the Loan out reason is no longer needed; that pick list value stays for existing records and an Admin can retire it.

**Stocktake (v1.2)**

A stocktake (Spectrum: Inventory) checks that the objects recorded in a location are really there. Staff start a stocktake for a location and its sub-locations, record each object they find by scanning its label with a phone camera or ticking it on a list, then finish with a report of what was found, what is missing and what is in the wrong place. Every signed in User and Admin can run stocktakes; Admins set the defaults in Settings, Stocktake. The design rests on eight points (the Team, 4 December 2026):

1. **Start with a location.** A stocktake has a number (`ST-000001`, prefix and digits in Settings, Defaults and numbering), an optional name, the location it covers and whether it includes sub-locations (on by default). Starting it takes a snapshot of the objects recorded there (Received, Under review and Accessioned, and borrowed objects that are In), so objects moved later do not change the list being checked. Objects out on loan are not expected, because they are at the On loan location. Many stocktakes can be in progress at once, including ones that overlap; the start page warns about an overlap but does not stop it.
2. **Scan or tick.** The phone scan page reads the Code 128 barcode (the object number) and the QR code (the object's website address) on the app's labels with the phone camera, and also takes the object number or accession number typed by hand or by a USB or Bluetooth barcode scanner. Phones that cannot open the live camera can take a photo of the label instead. On the stocktake page, staff can tick objects on the list, one at a time or in bulk. The person can choose which sub-location they are checking, so the app knows where each object was found.
3. **Several people at once.** Any number of staff can record objects in the same stocktake at the same time. Each scan or tick is saved as its own event with a code made on the device, so a scan sent twice counts once, and when two people record the same object differently the latest action wins. Each person sees everyone's progress, refreshed every 15 seconds (configurable).
4. **Offline first on phones.** The scan page keeps working without a connection: it stores the stocktake's object list on the phone, records scans in the phone's own storage, and sends them when the connection returns, showing how many are waiting. An object that is not on the list is resolved by the server when the scans are sent. Offline use and the live camera need a secure (HTTPS) address, which every production installation has through automatic HTTPS. Hardened after the offline review (the Team chose to fix all thirteen gaps, 5 December 2026):
    - The page is kept for offline use however it was opened (including from the link on the stocktake page) and survives app updates: the service worker keeps it in its own cache, with the code of the release it came from, until it can be refreshed. The offline notice of the installed app lists the scan pages kept on the device.
    - The phone asks the browser to keep its storage, warns when scans have waited longer than a set time (24 hours at install), keeps each object as its own row so long lists stay quick and reopening offline keeps the ticks, and deletes a finished stocktake's copy after a set time (30 days at install), never while scans wait.
    - The page tells a lost connection (Offline) apart from a signed out session (Signed out) and a server that refused the scans (Not saving, with the reason). One scan the server cannot save no longer holds up the others. The browser asks before the page is closed with scans waiting, and on Chrome and Android the service worker sends them in the background when the connection returns.
    - Each scan records who made it; on a shared phone, another person's waiting scans stay until that person signs in again.
    - The server measures each phone's clock; scan times are corrected by the offset and the page warns when the clock is out by more than a set limit (2 minutes at install).
    - Each phone checks in with how many scans it still holds. The stocktake page lists the phones, and Finish warns about any still holding scans. Scans that arrive after Finish are kept, not counted, and listed in the report under **Arrived late**, where an object marked Missing can be marked as found.
    - Finish and Cancel lock the stocktake, so every scan is either counted or late, never lost in between.
    - Tested by database tests (resends, shared phones, check ins, late scans, Finish racing a sync) in CI and a browser test of offline use (`npm run e2e:offline`).
5. **Quick condition and note.** For each object found, staff can pick a condition from the existing Condition pick list and add a short note. When the stocktake finishes, the condition and note update the object's condition, condition notes and condition date (a note alone updates the notes; a condition alone keeps the existing notes), and the change is written to the object's history. Fixed 5 December 2026 after the Team found notes were not carried over; migration 0016 brought over notes from finished stocktakes where the stocktake's condition still stands and nobody had edited the notes since.
6. **Misplaced objects are flagged for review.** An object is misplaced when it is found somewhere other than its recorded location (or a place inside it): either an expected object found on another shelf, or an object from elsewhere found here. The report lists them with where they were recorded and where they were found. Staff select some or all and press **Update location** to move them to where they were found (writing normal movement history with the stocktake number as the reason), or **Leave as recorded** to clear the flag.
7. **Missing objects are marked Missing.** Expected objects not found by the end appear as Missing in the report and, when the stocktake finishes, are marked **Missing** on their record with the stocktake number and date (a switch in Settings, Stocktake can turn this off). Missing is a flag alongside the object's status, not a new status, so an accessioned object stays accessioned and its accession number and history are kept. Missing shows as a badge on the record and in the Objects list, which can filter by it. It is reversed with **Mark as found** on the record (optionally moving the object), or automatically when a later stocktake finds the object. Nothing is deleted.
8. **Finish, report and export.** **Finish stocktake** shows the totals and asks for confirmation; the stocktake then becomes read only, apart from the misplaced review. The report shows Found, Missing, Misplaced and Unknown codes (scans that matched no object), with counts, and exports as CSV and as a print ready page to print or save as PDF. A stocktake that should not count can be **Cancelled** before it finishes; nothing changes on any object and it is kept, read only.

No reminders are sent for locations that have not been checked. The six dashboard cards stay as they are; stocktakes have their own page in the menu.

**Testing the camera and offline mode on a phone.** Browsers allow the live camera and offline pages only on HTTPS addresses (or localhost). On a local network, either give the container the computer's address as `SITE_ADDRESS` (for example `192.168.68.100`), so Caddy serves HTTPS with its own local certificate, and install Caddy's local root certificate on the phone; or, on Android, list the address under Chrome's "Insecure origins treated as secure" setting. Without HTTPS, scanning by photo, typing and USB or Bluetooth scanners still work while the page is open, and scans made while the connection drops are still kept and sent later.

## 6. Roadmap: four phases, each closed by a gate

Build in four phases and release v1.0 only after a real pilot collection is using it and its public website is live.

Version 1.0 ships once a pilot collection is live on its own website. The four phases run in order, each closed by a gate; gates decide progress, not dates.

| Phase | Scope | Gate |
| --- | --- | --- |
| 0. Foundations | Repo, licence, CI; Docker image, volumes; schema and migrations; login and roles; location tree | Installs with one command |
| 1. Core records | Receive and accession; catalogue record; move and history; media upload, primary; derivative jobs; dashboard cards | Pilot enters 100 real objects |
| 2. Publish (v1.0) | Public website; visibility rules; stories and attachments (Stories and Attachments tabs on the object record, PDF preview, shown on the website when Public); CSV import and export; object exit; backups and restore | **Pilot website goes live** |
| 3. Extend (v1.1, v1.2) | Built: open API (opt in), static site export, IIIF, loans in and out, inventory stocktake. Built: staff roster, object handling (hazard flags). Backlog: Admin dashboard. Out of scope: aggregator exports | Order set by user requests |

**Progress (3 December 2026).** Phases 0 and 1 are built. In Phase 2 the public website, visibility rules, stories, attachments, CSV import and export, object exit, backups and restore, video poster frames and the images zip in CSV import are built, so Phase 2 is complete apart from the pilot website gate. In Phase 3 the open API, IIIF manifests, the static site export (Built site download) and loans in and out with Contacts are built, and stocktake followed (the Team, 4 December 2026). The Admin dashboard stays on the backlog, and aggregator exports are out of scope (the Team, 4 December 2026). Also built along the way: object handling with hazard flags (13 December 2026), barcode and QR code labels, sortable and filterable tables with date range filters, the calendar date picker in the Regional date format, weekly reminder emails, the About page, JSON export and import of full object records, and the Stories page with its own menu item, dashboard card and stories file import (5 December 2026).

**Sample data.** A Hitchhiker's Guide to the Galaxy themed sample set (5 locations, 24 objects covering every Phase 1 stage, an assembly, a collection group, a restricted object and three sample user fields) lives in `app/collection-mgr/seed` and loads with `cml-seed hitchhiker`. It is for testing and demonstrations only and follows the import location rule: an unknown location code rejects the whole file. `cml-seed-images` then gives every sample object a picture: openly licensed stand ins from Wikimedia Commons (public domain or Creative Commons, credited on the image) where the manifest lists one, and original drawn pictures for the rest (the Team, 12 December 2026).

Phase 0 also sets up the help framework and its build check, so every later feature ships with its help.

**Admin dashboard (backlog).** A separate dashboard where an Admin sees a summary of activity statistics for their collection, such as objects received, accessioned and exited over time, recent changes by user, and publishing activity. Detail will be defined in version 2.

**Object handling (built 13 December 2026).** Staff flag an object with any number of hazards from the Hazard types pick list (for example asbestos, lead, arsenic or pesticide residue, mercury, radioactive material, firearms and ammunition, cellulose nitrate film, sharp, heavy or fragile items), under Handling on the edit page, with free text handling notes. Admins keep the Hazard types list in Settings, Pick lists like the other lists (add, rename, reorder, retire, restore; never delete), and each type has a short handling note. It is seeded with fifteen common museum hazards and general starting notes. When an object has one or more hazards, every user who opens it sees a "Warning: Hazardous object" box at the top of the record listing each hazard with its note and the object's handling notes, plus a Hazardous badge; the Objects list shows a warning triangle by the title and a Hazardous filter. Barcode labels for hazardous objects carry a hazard icon (yellow triangle, black border, black exclamation mark, drawn as an original SVG) on the left, on every sheet with or without the QR code; Settings, Labels has a Hazard icon switch, on by default. Hazards are staff only: never on the website or in the open API, because they are operational safety information rather than public interpretation. They are in CSV (`hazards`, `hazard_note`) and JSON (`hazards`, `hazardNote`) import and export, and the eHive importer maps Handling details to handling notes (the Team, 13 December 2026).

**eHive importer (built 11 December 2026).** An Admin only Import from eHive page that turns an eHive Detail CSV report into objects JSON and runs it through the existing JSON import (dry run, upsert, Undo), with saved column and location mappings, and a separate images step from a zip (fetching images through the eHive API is not built). Design and open questions in [ehive-importer-design.md](ehive-importer-design.md) (the Team, 11 December 2026).

**Staff roster ("Stage 3", built 5 December 2026).** A simple roster of who is on which duty and when, for small teams of staff and volunteers. Requirements and answers to the clarifying questions from the Team, 5 December 2026. Built as described below; the notes after the list record choices made while building.

1. **Staff role.** A third role, Staff, for volunteers and others who do not manage objects. Staff sign in with the usual emailed code and see only Roster, Messages, their own Profile and Help: no dashboard, objects, search or Settings. Every other staff page and endpoint is refused by a deny by default check in the request guard (`staff-access.ts`), and Staff land on the Roster. On a phone Staff get a bar along the bottom (Roster, Messages, Profile) instead of the menu. On the roster Staff see colleagues' names and profile pictures, never emails or phone numbers.
2. **Manage Roster permission.** A tick box per user in Settings, Users. Admins always have it, so nobody is locked out; Users and Staff have it only when an Admin ticks it. It replaces the earlier rule that every Admin and User manages the roster. Holders add, edit and cancel roster entries (cancelling is a status change, never a delete). People without it ask for changes by message; there are no self service swaps.
3. **Roster entries.** Each entry is one person on one duty: the person, the duty, the date, start and end times and an optional note. The duty is only an attribute picked from the Duties list: there are no headcounts, gap tracking or approval workflow. Repeating entries (weekly, fortnightly or monthly, for example museum duty every Saturday 10:00 to 16:00) are created 12 weeks ahead (configurable in Settings, Roster), and an edit applies to this entry or to this and all later ones. Times use the Regional time zone.
4. **Duties list.** Admins manage it in Settings, Roster: a name and an active flag, nothing more. Starting values: Museum duty, Front desk, Stocktake, Cleaning and Other.
5. **Unavailable.** Everyone marks their own unavailable time, either once (all day or between two times) or repeating (for example every Tuesday, or weekdays 09:00 to 12:00, with an optional end date). Roster managers can enter it for anyone, for example after a phone call. The reason is optional and only the person and roster managers see it. Rostering someone who is unavailable or already rostered at that time shows a warning; the manager can go ahead and the entry carries a badge.
6. **Calendar.** Month, Week, Day and Agenda views. The Day, Week and Agenda views are ported from Rosty (see Reuse below) and a simple Month grid is added, so no calendar library is needed. Everyone can see the whole roster and filter it to My duties, People on the same duty at the same time, a duty and, for roster managers, a person.
7. **Messages.** Messages inside the app about roster needs and requests, such as "I am sick on Saturday" or "can I swap to Sunday". Everyone writes only to the roster managers' shared inbox; there is no person to person messaging. Each message starts a thread that roster managers reply to, and all roster managers see every thread; a person sees only their own threads. No attachments for now, so sick leave forms stay outside the app. Messages are staff only, never on the website or API, and are retired, never deleted (the Team, 5 December 2026).
8. **Email notices.** Optional and chosen by each person in Profile: Off, Straight away, Daily summary or Weekly summary, covering new, changed and cancelled roster entries and new messages, plus an optional reminder the day before a duty. Admins set the starting choice in Settings, Roster (Off at install). Sent through the existing email settings and background jobs.
9. **Extras.** Each person has a private calendar feed link (iCal) so their duties appear in Google, Apple or Outlook calendars; the link can be reset. Roster managers can download a CSV of hours per person for a date range, for volunteer recognition and grant reports. No offline use in the first version.

**Reuse from Rosty.** Rosty, an existing roster app (a private roster repository), uses the same core stack (SvelteKit 2 with Svelte 5, Drizzle, PostgreSQL, Better Auth email codes), so its roster logic can be carried over: the calendar and agenda views, conflict detection (unavailable or already rostered, with badges), unavailability management by managers, threaded messages with email notices and the staff mobile bottom bar (Schedule, Messages, Profile). What changes: Rosty's Bootstrap styling is redrawn with shadcn-svelte and Tailwind; organisations (multi tenancy), Stripe billing, resources, equipment, roster periods and the Gantt view are left out; hard deletes become status changes; unavailability gains repeats; message attachments are left out for now. The Rosty code's owner has agreed that code copied from it is released under this project's AGPL-3.0 licence (5 December 2026).

**Built (the Team, 5 December 2026).** Roster and Messages are in the side menu for everyone (Messages shows an unread count). Choices made while building:

- **Optional, off at install (the Team, 5 December 2026).** The roster is an optional feature like the website and the open API: a **Staff roster** switch at the top of Settings, Roster, off at install. While it is off, Roster and Messages leave the menu, their pages and the calendar feeds answer "not found", roster emails and repeats pause, the Profile roster sections and the Manage Roster tick are hidden, and nothing is deleted. Staff can still sign in and land on their Profile, with Help; the Team will add more Staff features later, so the Staff role is never locked out.
- **Messages have their own switch (the Team, 5 December 2026).** In-app messages are optional too: a **Messages** switch on Settings, Messages, off at install, separate from the roster. Messages work with the roster on or off; with the roster off they still go to the roster managers' inbox (Admins and people with Manage Roster), and "Ask for a change" on a duty is simply not there. The Manage Roster tick in Users shows while either switch is on. Notice emails for messages still follow each person's Profile choice. Staff land on the Roster, else Messages, else their Profile.

- **Repeats.** Weekly, fortnightly, or monthly on the same weekday of the same week of the month (for example the 2nd Saturday; months without a 5th Saturday are skipped). Entries are created up to the weeks ahead in Settings, Roster (12) and a background check adds more every hour. "This and all later entries" changes the person, duty, times, note and until date of the later entries and the repeat; changing the pattern itself means cancelling the later entries and adding a new repeat. Cancelling "this and later" ends the repeat the day before.
- **Times.** Entries are stored as instants and shown in the Regional time zone, whatever the device; overnight duties are not supported (the end must be after the start on the same day).
- **Clashes.** Saving checks every day of a repeat against the person's unavailable time and other duties and lists the clashing days; **Save anyway** goes ahead. Warning triangles on the roster are worked out when it is shown, so they appear or clear as unavailable time changes.
- **Calendar.** Week and Day show the hours in Settings, Roster (07:00 to 19:00) and grow to fit any duty outside them; overlapping duties sit side by side (Rosty's column layout). Striped blocks show unavailable time: everyone sees their own, roster managers everyone's. Roster managers add a duty from **Add to roster**, an empty time in Week or Day, or a day in Month.
- **Messages.** Threads with the roster managers; the sender can withdraw a message (shown as withdrawn). Roster managers' notices cover every new thread and reply; a person's cover replies to them.
- **Emails.** Queued per person and sent straight away, or in a daily summary at the summary hour, or weekly on the summary day (07:00 and Monday at install), plus a reminder at 17:00 the day before. People who chose Off get nothing queued.
- **Calendar link.** A private iCalendar feed at `/api/roster-feed/<token>.ics` (the calendar apps cannot sign in); only a hash of the token is stored, so the link is shown once and can be reset or turned off in Profile. Admins can turn all links off in Settings, Roster. Cancelled duties stay in the feed marked cancelled so calendars drop them.
- **Hours.** **Hours** on the Roster (roster managers) downloads a CSV of person, job role, duty, number of duties and hours for a date range; cancelled duties are left out.
- **Duties list.** Settings, Roster: add, rename, retire and restore; starting values Museum duty, Front desk, Stocktake, Cleaning and Other.

Each phase ends with a usable product, so a pilot can start in Phase 1 and give feedback before publishing is built. The project is built together without time estimates, so the gates, not dates, decide when a phase is done.

## Decision log, assumptions and connectors

Every design question raised has been answered; the table records each decision, all made on 3 December 2026.

| Topic | Decision |
| --- | --- |
| Database packaging | PostgreSQL runs inside the single container. An external `DATABASE_URL` stays an advanced option only. |
| Public demo | Demo mode with a one button shared sign in, no email, locked backups, email and users, and a nightly reset; the demo runs at collection-mgr-demo.dat3.app behind nginx (the Team, 7 December 2026). |
| Secure web address | Automatic HTTPS (Let's Encrypt) built into the container; can be switched off behind an existing proxy. |
| Public website | Static site built with Astro from Public records when a User or Admin clicks Publish; optional auto publish, off by default. |
| Feature switches | Public website, open API, built site download, staff roster and messages toggled in Settings; all off at install. Email reminders for waiting objects is a staff only switch, on at install. |
| Dashboard | Six cards, one per Spectrum stage: Object entry, Acquisition and accessioning, Cataloguing, Locations and movement, Media and publishing, Object exit. |
| Scope | Five Spectrum procedures in v1; loans in and out in v1.1; Inventory (stocktake) in v1.2. |
| Date entry | Every date field uses the shadcn-svelte date picker (Popover and Calendar) with month and year lists. It shows dates in the Regional date format and starts weeks on the Regional week start (Monday at install), never the browser's locale; forms still send ISO dates (YYYY-MM-DD). |
| Object numbering | Permanent object number from onboarding (`OBJ-000123`, prefix configurable); status shows progress. |
| Accession numbers | Separate field, format Year.Acquisition.Item, for example 2026.3.1. |
| Deleting records | Logical deletes by status only; only never accessioned objects can be Deleted; Admins can restore. |
| Collection groups | Default grouping is a collection received as a whole (for example a pottery collection); other groupings later. |
| Pick lists | Admin managed lists for object type, materials, condition, hazard types (with handling notes) and other reasons; free text subject tags. Condition labels are maintained inside Settings, Pick lists. |
| Condition | Simple condition, note and date per object; labels come from the pick list in Settings. |
| User fields | Unlimited Admin defined fields on objects, collections and stories: seven data types, placed in a page section, with website, open API and Restricted (Admins only) switches and a permanent id (the Team, 10 December 2026). |
| Valuations | Recorded against objects, visible to staff only. |
| Branding, themes, devices | Org branding for staff app and website; light and dark mode; responsive for phone, tablet and desktop. |
| In app help | Help on every card and screen, maintained with each feature. |
| Authentication | Better Auth Email OTP only: emailed one time codes, no passwords, no other methods for now. |
| Email | SMTP settings in Settings, captured in the first run wizard. |
| User roles | User (all object management) and Admin (adds settings, configuration and user management). |
| User management | Admins create users (first name, last name, email, role) and can deactivate others, never themselves. |
| User profiles | Picture, job role and bio. Each person edits their own from the avatar menu (Profile); Admins edit anyone's in Settings, Users. Job role does not affect permissions. |
| Code licence | AGPL-3.0-only, with the notice "© 2026 The Collection Mgr - Lite Team"; full text in LICENSE at the repo root (the Team, 3 December 2026; notice changed to the team name, the Team, 5 December 2026). |
| Delivery | Built together as a project; no time estimates. |
| Pilot data | No pilot spreadsheet yet; draft a sample CSV when ready to load data. |
| Defaults | Metric units and YYYY-MM-DD dates by default; every default is configurable by an Admin in Settings. |
| Shared code | Code shared by the two apps (database schema, public view, UI pieces) lives in /app/packages. |
| Location codes | Every location has a short unique code as well as its name; CSV imports refer to locations by code. |
| Receipt numbers | Each arrival gets a receipt number (`R-000045`, prefix and length configurable) shared by all objects recorded in that entry. |
| Valuation age | The Cataloguing card flags objects whose latest valuation is older than 5 years; the age is configurable in Defaults. |
| CSV import and locations | Imports never create locations, for Admins or Users. If any row has an unknown location code the whole batch is rejected, to keep the location hierarchy maintained properly. |
| Website content (Phase 2) | Only Accessioned, Public objects go on the website. Staff preview, Settings, Website and an auto publish hour were added while building. |
| Object exit (Phase 2) | Two steps (start, then complete), with cancel and Admin reverse; parts move with their whole. |
| Tables | All tables sort by clicking a column heading, filter per column and remember each person's view between visits (the Team, 3 December 2026). Rows per page starts at 25, configurable in Defaults. |
| Import undo (Phase 2) | Undo marks imported objects Deleted and frees their accession numbers. |
| CSV export (Phase 2) | Export follows the Objects list filters and uses the import template columns; valuations excluded. |
| JSON export and import | Full records as JSON following the Objects list filters, with a versioned JSON Schema. The same file imports as an upsert matched by object number, then accession number; it may change catalogue fields, location, collection, visibility, user fields, stories and valuations, never status, numbers or media (the Team, 3 December 2026). |
| Stories (Phase 2) | Built as a Stories tab with a Tiptap editor saving Markdown, an "As told by" line, an optional featured image from the object's images and a staff only source note. The website shows them on the object page and on a Stories page whose cards link to the story on the object page. |
| Attachments (Phase 2) | Built as an Attachments tab. Accepted types: PDF, Word, OpenDocument, RTF, text, Markdown, spreadsheets, slides and scanned images. PDFs get a first page preview (poppler) and open in a pdf.js viewer; other types download. Public attachments on Public objects are downloads on the object page. |
| IIIF (Phase 3) | Presentation 3.0 manifests and a collection, served by the open API and behind its switch; static Large images, no image server. |
| Dublin Core (Phase 3) | Simple Dublin Core records (JSON-LD or oai_dc XML) for one object or a searchable list, served by the open API and behind its switch; fixed mapping, user fields not mapped, no OAI-PMH. |
| Open API (Phase 3) | Built with collections, locations, stories (Markdown and HTML) and documents. Live data through the public views, files served by the API, per minute limits and optional hashed keys managed in Settings, Open API. |
| New media visibility | New media inherits the object's visibility at upload, then can be changed per item; attachments and stories stay Private by default (the Team, 3 December 2026). |
| Backups (Phase 2) | Nightly database dumps on at install (hour and days kept set in Settings, Backups). Full backups download as a zip and are not stored. Restore runs at container start, after a safety dump, and rolls back on failure. Backups do not carry the secrets, so a restore onto a new server needs the mail password entered again. |
| Barcode labels | Code 128 from the object number (not the accession number, which can change), drawn as SVG by the app with no extra library. QR codes added beside the barcode (the Team, 3 December 2026), linking to the object's website page and drawn with the MIT licensed qrcode-generator library. Built in Avery sheets plus one Admin defined sheet; the default sheet is L7160 (the Team's request, 3 December 2026; layout choices made while building). |
| App updates (Phase 2) | Open staff tabs check for a new version every minute and reload instead of showing an error after an update. |
| Ways of working | The Team commits straight to main; community contributors open pull requests from a fork with a DCO sign-off, reviewed and squash merged by the Team (CONTRIBUTING.md). Standing rules for contributors and Claude are in CLAUDE.md at the repo root. |
| Code documentation | Every TypeScript module opens with a purpose and logic header; exported functions and classes carry TSDoc; comments explain why and mark shortcuts `TODO(debt):`; big choices are recorded as Architecture Decision Records in docs/adr; ARCHITECTURE.md, CONTRIBUTING.md and folder READMEs give new developers the map. `npm run lint` (ESLint with eslint-plugin-jsdoc and a module header rule) enforces headers and TSDoc in CI (the Team, 5 December 2026). |
| Admin dashboard | Stays on the backlog: a summary of activity statistics for Admins; detail to be added later (the Team, 4 December 2026). |
| Aggregator exports | Out of scope, for example Trove feeds (the Team, 4 December 2026). |
| Staff roster | Built 5 December 2026: a Staff role that sees only the roster; a Manage Roster tick per user (Admins always); roster entries with a duty attribute and repeats; unavailable time, single or repeating; month, week, day and agenda calendar ported from the Rosty app; in-app messages to the roster managers' inbox only (no person to person), no attachments for now; optional email notices per person (immediately, daily or weekly); iCal feed and hours CSV (the Team, 5 December 2026). |
| Loans (v1.1) | Loans out and in, available to all staff, with no approval step. Borrowers and lenders are reusable Contacts (the party list). One loan covers many objects and parts follow their whole. Loaned out objects move to a system On loan location and back to where they were; borrowed objects arrive in a location the person picks. Documents attach to the loan and the app prints a loan agreement. The weekly reminder lists loans due soon (30 days, configurable) and overdue. Optional insurance value per loan. Borrowed objects follow the normal visibility rules, with the lender's credit line (the Team, 4 December 2026). |
| Stocktake offline hardening | All thirteen gaps from the offline first review fixed: page kept across in-app links and updates, persistent storage, per user queue, clear sync states, leave warning and background sending, clock correction, phone check ins with a Finish warning, Arrived late scans in the report, Finish lock, phone clean up, and tests. New Settings, Stocktake values: waiting scan warning (24 hours), phone clock warning (2 minutes) and days phones keep finished stocktakes (30) (the Team, 5 December 2026). |
| Stocktake (v1.2) | Starts from a location and its sub-locations; scan labels with the phone camera (Code 128 and QR) or tick a list; misplaced objects flagged for review with a bulk Update location; missing objects shown in the report and marked Missing (a reversible flag, not a new status); quick condition and note; many people per stocktake and many stocktakes at once; offline first phone scanning; no reminders; on screen report with CSV and PDF export; both roles (the Team, 4 December 2026). |
| Installable app | The staff app installs as a web app on phones and computers. Name, colour and icon come from Settings, Branding; no extra setting. Records always come from the server, so the installed app needs a connection except on the stocktake scan page (the Team asked, 4 December 2026). |
| Media storage | Files kept outside the database in the /data/media folder (a mounted Docker volume); the database stores only paths, checksums and metadata. |
| Media processing | sharp (libvips) for image sizes; ffmpeg for video poster frames; poppler for PDF thumbnails and pdf.js for PDF viewing. |
| Attachments | Zero to many document attachments per object, separate from media; PDFs previewed in the app. |
| Stories | Zero to many stories per object, rich text edited in the UI, saved as Markdown, published as HTML when Public. |
| Website templates and style | Astro templates for objects, groups, stories and pages; branding and layout options written into the Astro config at each build; optional template overrides for developers. |
| Product website | A separate static Astro site in `/app/product-site` describes Collection Manager Lite itself (features, sample screens, capacity, licence, about, contact). Based on the MIT licensed Smoketest theme. Its contact form posts to one small server function that emails through SMTP settings held in the host's environment variables (the Team, 4 December 2026). Not part of the Docker image. |

**Assumptions**

- Australian defaults (metric, YYYY-MM-DD dates, Sydney time zone, AUD, ICIP restricted reason, Acknowledgement of Country footer) are starting values only; every default is configurable in the Admin interface.
- Australian privacy law applies to donor and contact details, which therefore stay staff only.
- One organisation per installation; shared hosting means one container per organisation.
- English only in v1, with all labels and help in translation files so other languages can follow.

**Connectors that would help**

- **GitHub:** needed once a repository exists, to hold the code, issues and this plan. You can [connect GitHub](https://claude.ai/connect-github) when ready.
- **Context7 (already connected):** gives current documentation for SvelteKit, shadcn-svelte, Better Auth, Drizzle and sharp during the build.
- **Mermaid Chart (already connected):** useful for keeping the data model diagram in the repository as code.
- **Neon (sign in expired):** could host a free development PostgreSQL database before the Docker image exists. Reconnect it under Settings, Connectors if you want this.
