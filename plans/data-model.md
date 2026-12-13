# Collection Manager Lite: Data Model

Matches the code as built through Phase 3, loans and stocktake (migrations 0000 to 0018: Phases 0 to 2, the open API and IIIF, loans in and out, stocktake, the capacity and database reviews, JSON import, stocktake phone check ins, the stocktake condition notes fix, user profiles and the staff roster), 5 December 2026. The schema source of truth is `app/packages/db/src/schema.ts`; this document explains it. When the schema changes, update this file in the same commit.

## Summary

The data model is thirty application tables in one PostgreSQL database, built around the `object` table, with five rules the database enforces and one set of views that decides what the public may see.

1. **One object table carries the whole life of an item.** Object entry, the acquisition decision, accessioning, cataloguing, location and exit are all columns on `object`, and `status` says where it is in its life. History lives in `movement`, `procedure_event` and `audit_log`.
2. **Everything else hangs off the object.** Media, attachments, stories and valuations are zero to many per object. Loans group many objects through `loan_object`, and stocktakes check many objects through `stocktake_item`. Locations, collection groups, parties (contacts), pick lists and rights statements are shared reference tables.
3. **The database enforces the hard rules.** One current location, at most one primary image, permanent object numbers, an accession number for every accessioned object, a reason for every Restricted record, and no physical deletes.
4. **Visibility is one setting per record, and publishing reads only the public views.** `public_object`, `public_media`, `public_story`, `public_attachment`, `public_collection_group` and `public_location` hold the one rule for the website and the open API.
5. **Files never go in the database.** Originals, image sizes, attachment files and PDF previews are files under `/data/media`; rows keep only paths, checksums and details.

The sections below give the detail.

## 1. Hard rules the database enforces

| Rule | How it is enforced |
| --- | --- |
| Every object has exactly one current location | `object.current_location_id` is NOT NULL with a foreign key to `location`. New objects go to the Intake location (`setting.records.intakeLocationId`), which is seeded and can be renamed. |
| At most one primary media item per object | Partial unique index `media_one_primary_uq` on `media(object_id)` where `is_primary AND active`. |
| Permanent, unique object numbers | `object.object_number` is unique and set once from `object_number_seq` (format from Settings, for example `OBJ-000123`). |
| Accessioned objects have an accession number | Check `object_accessioned_has_number`; `accession_number` is unique when present. |
| Restricted records give a reason | Checks `*_restricted_has_reason` on `object`, `media`, `story` and `attachment`: Restricted requires `restricted_reason_id`. |
| No record is its own parent | Checks `object_not_own_parent` and `location_not_own_parent`. |
| Location codes are unique | Unique index `location_code_uq` on `upper(code)`, so `store-a` and `STORE-A` clash. |
| A loan's object is on it once | Partial unique index `loan_object_uq` on `loan_object(loan_id, object_id)` where `active`. |
| An attachment has exactly one owner | Check `attachment_one_owner`: either `object_id` or `loan_id` is set, never both. |
| Nothing is physically deleted | The app's database role has SELECT, INSERT and UPDATE only (`sql/grants.sql`, applied after every migration). Only Better Auth's `session` and `verification` rows, and old `sign_in_limit` counters, may be deleted. `audit_log` is insert only. Records retire through `status` or `active`. |

## 2. Tables

Column lists show the important fields; every table also has `id` (identity) and, where it is edited, `created_by`, `updated_by`, `created_at` and `updated_at`.

### Collection records

| Table | Purpose | Key fields | Relationships |
| --- | --- | --- | --- |
| `object` | One collection item or assembly, through its whole life | `object_number`, `accession_number`, `accession_sort_key`, `status`, `title`, `description`, `object_type_id`, `material_ids` (array), `hazard_ids` (array of hazard type lookups, staff only), `hazard_note` (handling notes, staff only), `subject_tags` (array), `maker`, `date_made` (free text) with `date_made_from` and `date_made_to` (years), `height_mm`, `width_mm`, `depth_mm`, `weight_g`, `dimensions_note`, `credit_line`, `inscription`, `condition_id`, `condition_note`, `condition_date`, `notes`, `visibility`, `restricted_reason_id`, `restricted_note`, `user_fields` (jsonb of user field values keyed by field code, see `user_field`) | `parent_id` to `object` (assemblies), `collection_group_id`, `current_location_id`, lookups for type, materials, hazards, condition and reasons |
| | Object entry | `receipt_number`, `entry_date`, `entry_reason_id`, `entry_party_id`, `entry_note` | `party` |
| | Acquisition decision and accessioning | `decision` (approved, declined), `decision_at`, `decision_by`, `decision_note`, `acquisition_method_id`, `acquisition_party_id`, `acquisition_date`, `acquisition_note`, `title_transferred`, `accessioned_at`, `accessioned_by` | `party`, `user` |
| | Object exit | `exit_started_at`, `exit_started_by`, `exit_reason_id`, `exit_party_id`, `exit_date`, `exit_authorised_by`, `exit_note`, `exited_at`, `exited_by`, `status_before_exit` | `party`, `user`, `lookup` (exit reason) |
| | Delete and import | `status_before_delete`, `import_batch_id` | `import_batch` |
| `media` | Images, audio and video for an object | `kind` (image, audio, video), `original_path`, `original_filename`, `mime`, `size`, `checksum`, `width`, `height`, `is_primary`, `sort_order`, `caption`, `alt_text`, `visibility`, `restricted_reason_id`, `rights_id`, `derivatives` (JSON of sizes), `derivative_status`, `derivative_error`, `active` | `object`, `rights`, `lookup` |
| `story` | Narratives about an object | `title`, `body` (Markdown), `storyteller` ("As told by"), `source_note` (staff only), `featured_media_id`, `sort_order`, `visibility`, `restricted_reason_id`, `user_fields` (jsonb, user field values), `active` | `object`, `media` (featured image, must be an image of the same object), `lookup` |
| `attachment` | Documents linked to an object or, staff only, to a loan | `title`, `description`, `original_filename`, `path`, `mime`, `size`, `checksum`, `preview_path`, `preview_status`, `page_count`, `sort_order`, `visibility`, `restricted_reason_id`, `active` | `object` or `loan` (one of the two), `lookup` |
| `valuation` | Valuations, staff only | `amount`, `currency`, `valued_on`, `type` (insurance, market, replacement, other), `valuer`, `notes`, `active` | `object` |
| `collection_group` | A collection received as a whole | `name`, `description`, `source_party_id`, `acquisition_reference`, `visibility`, `active`, `user_fields` (jsonb, as on `object`) | `party` |
| | Kept by the database | `parts_count` (parts not Deleted directly under the object) and `has_primary_image` (an active primary image exists), both maintained by triggers; never edited by the app | |
| | Search (staff only) | `search_text`, generated by Postgres from the fields the Objects search box looks in, trigram indexed (`object_search_trgm_idx`); never shown and never public | |
| | Missing (stocktake) | `missing_at`, `missing_stocktake_id` (a flag beside `status`, set when a stocktake finishes without finding the object, cleared by Mark as found or a later stocktake), index `object_missing_idx` | `stocktake` |

### Loans

| Table | Purpose | Key fields | Relationships |
| --- | --- | --- | --- |
| `loan` | One loan out (objects you lend) or loan in (objects you borrow), staff only | `loan_number` (unique, from `loan_out_number_seq` or `loan_in_number_seq`, for example `LO-000001` and `LI-000001`), `direction` (out, in), `status` (requested, agreed, active, returned, closed, cancelled), `contact_name`, `purpose`, `venue`, `start_date`, `due_date`, `agreed_on`, `active_on`, `returned_on`, `closed_on`, `cancelled_on`, `insurance_value`, `insurance_currency`, `insurance_note`, `credit_line` (loans in), `conditions`, `notes` | `party_id` to `party` (borrower or lender) |
| `loan_object` | The objects on a loan | `loan_id`, `object_id`, `previous_location_id` (where a lent object was before it went out, restored on return), `note`, `sort_order`, `active` | `loan`, `object`, `location` |

A loan has no Admin approval step. `active` shows as Out for a loan out and In for a loan in. Parts go with their whole when objects are added to a loan out. Marking a loan out as Out moves its objects to the system "On loan" location (`setting.loans.onLoanLocationId`, created by migration 0008 and protected from retiring) and records where each was; Mark as returned moves them back, or to one chosen location. Borrowed objects are ordinary `object` rows in Received status, recorded through Object entry with the lender as the entry party and kept out of the Object entry queue, its counts and its reminder. When a loan in is returned each borrowed object leaves through a completed exit to the lender; when one is cancelled they are marked deleted. The list of objects is fixed once a loan is Out or In. Loan documents are `attachment` rows with `loan_id` and are always Private.

### Stocktake

| Table | Purpose | Key fields | Relationships |
| --- | --- | --- | --- |
| `stocktake` | One inventory check of a location (Spectrum: Inventory), staff only | `stocktake_number` (unique, from `stocktake_number_seq`, for example `ST-000001`), `name`, `status` (open, finished, cancelled), `location_id`, `include_sublocations`, `notes`, `started_at`, `started_by`, `finished_at`, `finished_by`, `cancelled_at`, `cancelled_by`, and the counts saved at finish: `expected_count`, `found_count`, `missing_count`, `misplaced_count`, `unknown_count` | `location`, `user` |
| `stocktake_item` | One object in a stocktake: expected (in the snapshot taken at start) or found there unexpectedly | `stocktake_id`, `object_id`, `expected`, `expected_location_id`, `found_at`, `found_by`, `found_location_id`, `method` (scan, photo, typed, tick, whole), `condition_id`, `note`, `review` (moved, left), `reviewed_at`, `reviewed_by`, `last_event_id`, `last_event_at`; unique on (`stocktake_id`, `object_id`) | `stocktake`, `object`, `location`, `lookup` (condition), `user` |
| `stocktake_event` | Every scan, tick and undo as it arrived, insert only | `stocktake_id`, `client_id` (unique, made on the device so a resend counts once), `user_id`, `action` (found, not_found), `object_id`, `code` (as scanned), `method`, `location_id`, `condition_id`, `note`, `happened_at` (device time, corrected by the phone's measured clock offset and kept between the start and now), `received_at`, `outcome` (applied, ignored, unknown, late), `device` (the phone's own code) | `stocktake`, `object`, `location`, `user` |
| `stocktake_device` | Each phone and person working on a stocktake, as it last checked in, so the stocktake page can warn before Finish while phones still hold scans; updated in place | `stocktake_id`, `device_id` (a random code the phone makes once), `user_id`, `waiting` (scans still on the phone), `oldest_waiting_at`, `clock_offset_ms` (phone clock minus server clock), `user_agent`, `first_seen_at`, `last_seen_at`; unique on (`stocktake_id`, `device_id`, `user_id`) | `stocktake`, `user` |

When two events touch the same object, the one that happened later wins; an older event arriving after a newer one is kept with outcome `ignored` and changes nothing. An event that arrives after the stocktake finished or was cancelled is kept with outcome `late`, not counted, and listed in the report under Arrived late. A code that matches no object is kept with outcome `unknown` and listed under Unknown codes. Each event takes a shared lock on its `stocktake` row and Finish and Cancel take it exclusively, so an event is either counted by Finish or late, never lost in between. A scan made by another person on a shared phone, or one the server could not save, is not stored: the phone keeps it and sends it later. Parts are found with their whole (`method` whole), a switch in Settings, Stocktake. Finishing marks expected objects that were not found as Missing (unless they are now on loan, and only while the Settings switch is on), clears Missing on objects that were found, applies new conditions and condition notes (`stocktake_item.condition_id` and `note` to `object.condition_id`, `condition_note` and `condition_date`), and saves the counts. Update location writes normal `movement` rows with the stocktake number as the reason. The app role cannot UPDATE `stocktake_event` (`sql/grants.sql`).

### History

| Table | Purpose | Key fields |
| --- | --- | --- |
| `movement` | Location history, one row per move, written automatically | `object_id`, `from_location_id`, `to_location_id`, `moved_at`, `moved_by`, `reason` |
| `procedure_event` | Spectrum actions on an object | `object_id`, `type`, `at`, `event_date`, `user_id`, `notes`, `details` (JSON) |
| `audit_log` | Every create, edit and status change, insert only | `at`, `user_id`, `table_name`, `record_id`, `action`, `changes` (field by field before and after), `note` |

`procedure_event.type` is one of: entry, review, approve, decline, accession, accession_number_change, exit_start, exit_cancel, exit, exit_reverse, delete, restore, import, import_undo, loan_out, loan_in, loan_return, missing, found.

The History tab on an object shows its procedure events plus audit rows for the object and for its stories and attachments. Audit rows on site related tables also count as "changes since the last publish".

### Reference data

| Table | Purpose | Key fields |
| --- | --- | --- |
| `location` | User defined tree of places | `parent_id`, `code` (short, unique ignoring case, used in CSV files and on labels), `name`, `kind` (site, building, room, display, storage, unit), `description`, `sort_order`, `is_public_display`, `active` |
| `party` | Contacts: people and organisations (donors, vendors, owners, borrowers, lenders), managed on the Contacts page | `name`, `kind` (person, organisation, unknown), `email`, `phone`, `address`, `notes` (all staff only), `active` |
| `lookup` | Every Admin managed pick list | `list`, `label` (unique within a list), `note` (optional; the handling note for hazard types), `sort_order`, `active` |
| `rights` | Reusable rights statements | `label`, `licence_code`, `url`, `holder`, `notes`, `sort_order`, `active` |

`lookup.list` is one of: object_type, material, condition, restricted_reason, exit_reason, acquisition_method, entry_reason, hazard. Retired values stay on old records.

Hazards (the Team, 13 December 2026): `object.hazard_ids` holds any number of `hazard` lookups, so an object has many hazard types and a type is on many objects (the same array pattern as materials, with GIN index `object_hazards_idx`). Any hazard makes the object hazardous: a warning on the record, a filter on the Objects list and a hazard icon on its labels. The starting Hazard types are added by `packages/db/sql/seed-hazard-types.sql`, which `migrate.ts` runs after the migrations because Postgres will not use an enum value in the transaction that added it; it only adds them when the list has no hazard types at all. Hazards and handling notes are staff only and are not in any public view.

### User fields

Admin defined extra fields with no fixed limit (the Team, 10 December 2026), replacing the five fixed custom fields. Managed in Settings, User fields.

| Table | Purpose | Key fields |
| --- | --- | --- |
| `user_field` | One field definition | `code` (generated from the id, `UF-0001`, unique, never changes), `record_type` (object, collection, story), `section` (page section id: object core, size, condition, more, entry, notes; collection details, more; story details, more), `name`, `description` (hint under the field), `data_type` (text, longtext, number, date, boolean, choice, link), `choices` (text array, pick lists only), `required`, `show_on_website`, `show_in_api`, `restricted` (Admins only, never public), `sort_order`, `active`, `legacy_key` (text1 to date2 for a field that replaced an old custom field, unique), `created_by`, `updated_by` |

Values live on the record in `user_fields` jsonb, keyed by `code`: strings for text, long text, dates (YYYY-MM-DD), choices and links; numbers for numbers; `true` for a ticked Yes/No. Empty values and unticked boxes are not stored. Rules (in `src/lib/server/user-fields.ts`): names unique among active fields of a record type (CSV columns are matched by name); the record type never changes; the data type cannot change once any record holds a value; fields are retired, never deleted, and keep their values. Restricted fields are hidden from Users in the app, in exports and in imports. See [ADR 0017](../docs/adr/0017-user-fields-in-jsonb.md).

### People, settings and system

| Table | Purpose | Key fields |
| --- | --- | --- |
| `user` | Staff | `first_name`, `last_name`, `email` (unique, used to sign in), `role` (admin, user, staff: sets permissions; staff see only the roster, messages, their profile and help), `can_manage_roster` (the Manage Roster tick for users and staff; Admins always manage the roster), `active`, `last_sign_in_at`, `invited_at`; profile: `image` (path of the profile picture under `/data/media`, null shows initials), `job_role` (free text description such as Volunteer guide, no effect on permissions), `bio` (plain text, up to 1000 characters); roster: `roster_notify` (off, immediate, daily, weekly; null uses the Settings, Roster default), `roster_reminder` (day before reminder; null uses the default), `calendar_feed_hash` (unique SHA-256 hash of the private calendar link token, null when off). Profiles are staff only and never reach the public view |
| `session`, `account`, `verification` | Better Auth's own tables for sessions and one time codes | managed by Better Auth |
| `sign_in_limit` | Sign in limit counters, one row per email (`email:<address>`) and per device address (`ip:<address>`): codes asked for in the current window, wrong codes in a row, and a pause time. Expiring auth data, tidied after a day (security review M1, the Team, 5 December 2026) | `key`, `window_start`, `codes`, `wrong_guesses`, `locked_until`, `updated_at` |
| `setting` | App configuration, one JSON value per group | `key`, `value`, `updated_by`, `updated_at` |
| `site_build` | One row per "Publish website" run | `status` (queued, running, succeeded, failed), `trigger` (manual, auto, rollback), `folder`, `started_by`, `queued_at`, `started_at`, `finished_at`, `object_count`, `image_count`, `page_count`, `size_bytes`, `error`, `log` |
| `api_key` | Optional keys for the open API (Phase 3). Only a SHA-256 hash is stored; revoking sets `active` false, never deletes | `name`, `prefix`, `key_hash` (unique), `note`, `active`, `request_count`, `last_used_at`, `created_by`, `revoked_at`, `revoked_by` |
| `import_batch` | One uploaded CSV or JSON file, its dry run and its result | `status` (checked, running, imported, failed, undone), `filename`, `mode` (received or accessioned for CSV, json for a JSON objects file, stories for a JSON stories file, ehive for an eHive CSV report), `row_count`, `imported_count`, `mapping`, `rows` (JSON imports keep `{ objects: [...] }`, stories imports `{ stories: [...] }`), `undo` (JSON, stories and eHive imports only: the values each change replaced, so Undo can put them back). An eHive batch keeps the report as `{ headers, rows }` in `rows` until it is imported, and the Admin's choices in `mapping`: `columns` (report heading to target), `locations` (eHive location to location code), `options`, `ehiveIdCode` (the "eHive record id" user field), and after the import `rights` (each record's rights statement for its images) and `images` (the images step: file, counts, problems and the media ids it added, so they can be retired), `error`, `imported_at`, `undone_at`, `undone_by` |

Setting groups (`setting.key`): branding (including the app name shown in the browser tab), regional (units, date format, week start for date pickers, time zone, currency, upload limit), numbering (object, receipt, loan out, loan in and stocktake prefixes and digits, accession format), features (website, API, staff roster, messages, built site download, weekly reminders with day and hour, auto publish), email (SMTP, password encrypted), roster (weeks of repeats created ahead, calendar hours shown, default email notice and reminder, summary hour and day, reminder hour, calendar links allowed), mediaSizes (including the profile picture square size and largest upload), records (Intake location, record defaults, valuation age and table rows per page), licensing (default rights), website (site text and layout), site (current and previous build), backups (nightly on or off, hour, days to keep), api (require a key, requests a minute without and with a key), security (codes per email and per device address, counting minutes, wrong codes before a pause, pause minutes, wrong setup codes before a one minute pause), labels (barcode label sheets turned on, default sheet, one Admin defined sheet, title, accession number and QR code switches, printer adjustment), loans (On loan location, days before due that count as due soon, include loans in the weekly reminder, credit line template, agreement title and standard terms), stocktake (include sub-locations by default, parts found with their whole, mark Missing at finish, apply conditions at finish, refresh seconds, beep and vibrate on scan, warning hours for waiting scans, warning minutes for a phone clock, days phones keep finished stocktakes), system. Defaults live in `app/packages/db/src/settings.ts`; every one can be changed by an Admin.

Background jobs (image sizes, PDF previews, publishing, imports) use pg-boss tables in their own `pgboss` schema, which holds no collection data.

### Staff roster

Built 5 December 2026 (the Team). All times are stored as `timestamptz` and shown in the Regional time zone. Nothing is deleted: entries are cancelled, duties, repeats, unavailable time and messages set `active` false.

| Table | Purpose | Key fields |
| --- | --- | --- |
| `roster_duty` | The Duties pick list, an attribute of a roster entry | `name` (unique), `active`. Seeded with Museum duty, Front desk, Stocktake, Cleaning and Other |
| `roster_series` | A repeat that creates roster entries | `user_id`, `duty_id`, `frequency` (weekly, fortnightly, monthly on the same weekday of the same week of the month), `start_time`, `end_time`, `starts_on`, `ends_on` (null repeats until stopped), `created_to` (entries exist up to this day), `note`, `active` |
| `roster_entry` | One person on one duty at one time | `user_id`, `duty_id`, `starts_at`, `ends_at`, `day` (local date), `note`, `series_id` (null for a one off), `status` (scheduled, cancelled), `reminded_at`. Unique on (`series_id`, `day`) |
| `unavailability` | Time a person cannot work, single or weekly | `user_id`, `repeat` (none, weekly), `starts_at` and `ends_at` (single), `weekdays`, `start_time`, `end_time`, `starts_on`, `ends_on` (weekly; null times mean all day), `reason`, `active` |
| `message` | Threads between a person and the roster managers' inbox | `thread_owner_id` (the person the thread is with), `sender_id`, `parent_id` (null on the first message), `subject` (first message), `body`, `active` (false when withdrawn) |
| `message_read` | How far each person has read each thread | `thread_id`, `user_id` (unique together), `last_read_id` |
| `roster_notice` | Email notices waiting for a person's next email | `user_id`, `kind`, `text`, `link`, `created_at`, `sent_at` |

## 3. Object status and numbering

| Status | Meaning | Reached by |
| --- | --- | --- |
| `received` | Recorded in Object entry, gets an object number and a receipt number | New entry or CSV import (received mode) |
| `under_review` | Being considered for the collection | Start review |
| `accessioned` | Part of the collection, has an accession number | Accession, or CSV import (accessioned mode) |
| `exited` | Has left; read only, kept forever | Complete exit (an Admin can reverse it) |
| `deleted` | Entered in error, hidden; only for never accessioned objects | Admin delete (restorable) or import undo |

An exit in progress keeps the current status and sets `exit_started_at`. The acquisition decision (`decision`) is separate from status, so a declined object stays in Object entry until it is returned through Object exit.

- **Object number:** permanent, from `object_number_seq`, for example `OBJ-000123`.
- **Receipt number:** one per arrival, shared by the objects in it, from `receipt_number_seq`, for example `R-000045`.
- **Loan number:** from `loan_out_number_seq` or `loan_in_number_seq`, prefix and digits from Settings, for example `LO-000001` and `LI-000001`.
- **Stocktake number:** from `stocktake_number_seq`, prefix and digits from Settings, for example `ST-000001`.
- **Accession number:** Year.Acquisition.Item (for example `2026.3.1`, parts `2026.3.1a`), unique, changed only by a logged Admin correction. `accession_sort_key` makes `2026.3.10` sort after `2026.3.9`. CSV import keeps legacy numbers as written; undoing an import frees them.

## 4. Visibility

Objects, media, stories, attachments and collection groups each have one `visibility`: `public`, `private` or `restricted` (staff only, with a reason).

| Record | Starts as | Published when |
| --- | --- | --- |
| Object | The default in Settings (Private at install) | Accessioned and Public, and every parent up the assembly is Public; or borrowed on a loan in that is In, Public, and not deleted or exited (shown with the loan's credit line) |
| Media | **The object's visibility at upload** (a Restricted object's reason is copied); can then be changed per item | Public, active, an image whose sizes are ready, on a published object |
| Story | Private | Public and active, on a published object; its featured image shows only if that image is published |
| Attachment | Private | Public and active, on a published object |
| Collection group | Private | Public and active |
| Location | Not a visibility setting | `is_public_display` and active, shown as "Currently on display at" when the website setting allows it |

Never published, whatever the visibility: loans and loan documents, insurance values, valuations, party contact details, entry, acquisition, condition and exit notes, story source notes, storage locations, user fields that are restricted, retired, or not marked "Show on website" (website) or "Show in the open API" (API).

## 5. The public views

The website build (`site-data.ts`) and the open API, including its IIIF manifests, read only these views, never the base tables.

| View | Migration | Contents |
| --- | --- | --- |
| `public_object` | 0004, 0008, 0010, 0020 | Published objects with public fields only, lookup labels, public collection group, public display location, and (since 0020) `website_fields` and `api_fields`: the user field values switched on for each, from the function `public_user_fields(record, values, channel)`. Since 0008 it also holds Public borrowed objects while their loan in is In, with `credit_line` taken from the loan. Since 0010 each row is tested on its own (it qualifies and so does every object above it in its assembly, checked by the function `object_chain_public(parent_id)`), with no WITH clause, so Postgres can use indexes when the API asks for one object or one page |
| `public_media` | 0004 | Published images: sizes, caption, alt text, rights statement |
| `public_collection_group` | 0004, 0020 | Public, active groups, with `website_fields` and `api_fields` (since 0020) |
| `public_user_field` | 0020 | Definitions (code, record type, section, name, data type, order, website and API switches) of active, not restricted user fields switched on for the website or API |
| `public_location` | 0004 | Active public display locations |
| `public_story` | 0006, 0020 | Published stories: title, Markdown body, storyteller, featured image id only if that image is in `public_media`, and (since 0020) `website_fields` and `api_fields` |
| `public_attachment` | 0006 | Published attachments: title, description, file details, preview only when ready |

## 6. Files on disk

All state is under `/data`: `db` (PostgreSQL), `media`, `site`, `site-templates`, `caddy`, `secrets` and `backups`.

| Path under `/data/media` | Holds |
| --- | --- |
| `originals/ab/cd/<sha256>.<ext>` | Media originals, untouched, named by content hash |
| `derived/<media id>/<size>.<ext>` | Image sizes (thumb, medium, large) from Settings, Media sizes, with metadata stripped; for a video, made from its poster frame |
| `attachments/ab/cd/<sha256>.<ext>` | Attachment files, untouched |
| `attachment-previews/<attachment id>/page1.webp` | First page preview of a PDF attachment |
| `import-zips/<batch id>.zip` | An images zip waiting for its CSV import; removed when the import finishes or is cancelled |
| `avatars/<user id>-<hash>.webp` | Staff profile pictures: a square from Settings, Media sizes, metadata stripped, served only to signed in staff; the old file is removed when a picture is replaced or removed (a personal photo, not a collection record) |

`/data/backups` holds database dumps (`nightly-`, `manual-`, `before-<version>-` and `before-restore-` `.sql.gz` files), uploaded backups, and `restore-request.json` / `restore-result.json` while a restore is asked for and after it runs. A full backup zip holds `manifest.json`, `database.sql.gz`, `media/...` and `site-templates/...`; it is streamed to the Admin and not kept on the server.

A publish copies only published files into `/data/site/builds/<folder>` (`media/<id>/...`, `files/<id>/...`, `brand/...`), so private files never reach the site.

## 7. Migrations

Migrations run automatically when the container starts, after an automatic database backup when the version changes.

| Migration | Adds |
| --- | --- |
| 0000_foundations | Users and Better Auth tables, `setting`, `location`, `lookup`, `audit_log` |
| 0001_seed_defaults | Intake location, starting pick lists and the Intake setting |
| 0002_core_records | `object`, `party`, `collection_group`, `movement`, `procedure_event`, `media`, `rights` (seeded with the Creative Commons and other statements), `valuation`; location codes; number sequences; trigram search indexes |
| 0003_publish_exit_import | `site_build`, `import_batch`, object exit and import columns, new procedure types |
| 0004_public_view | `public_object`, `public_media`, `public_collection_group`, `public_location` |
| 0005_stories_attachments | `story`, `attachment` |
| 0006_public_stories_attachments | `public_story`, `public_attachment` |
| 0007_api_keys | `api_key` |
| 0008_loans | `loan`, `loan_object`, `attachment.loan_id` (and `attachment.object_id` now nullable), loan number sequences, new procedure types, the On loan location and its setting, `public_object` with borrowed objects |
| 0009_stocktake | `stocktake`, `stocktake_item`, `stocktake_event`, `object.missing_at` and `missing_stocktake_id`, procedure types missing and found, `stocktake_number_seq` |
| 0010_capacity_public_view | `public_object` rewritten to test each row on its own (same rule, much faster for one object or one page), functions `object_chain_public` and `website_custom_field_shown`, index `object_catalogue_order_idx` on `object(accession_sort_key, object_number)` replacing `object_accession_sort_idx` |
| 0011_capacity_search | `object.search_text`, a generated column (function `object_search_text`) holding the numbers, title, maker, receipt number, subject tags, entry note and description that the staff Objects search looks in, with trigram index `object_search_trgm_idx`; index `object_entry_party_idx` so a search can match the source's name through an index |
| 0012_capacity_stored_counts | `object.parts_count` and `object.has_primary_image`, kept by the triggers `object_parts_count` (on object) and `media_primary_image` (on media) and filled for existing records, so lists, counts and sorts no longer run a subquery per row |
| 0013_json_import | `import_batch.undo` (jsonb) for JSON imports |
| 0014_db_review | Indexes from the database review: partial indexes `object_no_image_idx` (no primary image), `object_missing_core_idx` (no type or description), `object_entry_queue_idx` (Received and Under review, by entry date), `object_exited_idx` (Exited, by exit time) and `object_exit_progress_idx` (exits in progress); `object_title_sort_idx` on `lower(title), id`; `object_type_idx` and the GIN index `object_materials_idx` so the open API search can find objects by type or material name; the covering index `object_dashboard_idx` (status, decision, visibility, has_primary_image, entry_date, accessioned_at, current_location_id, including id) so the dashboard counts read the index, not the table. Written in SQL because Drizzle cannot declare INCLUDE. Also `fillfactor = 90` on `object` and `media` and earlier autovacuum and analyze (5% and 2%) on `object`, `media` and `audit_log`, so planner statistics catch up soon after a large import |
| 0015_phone_check_ins | `stocktake_device` (phone check ins for stocktakes) |
| 0016_stocktake_condition_notes | Data fix, no schema change: copies notes written during finished stocktakes to `object.condition_note` where the stocktake's condition still stands and the notes were not edited since, with an audit row each |
| 0017_user_profiles | `user.job_role` and `user.bio` for staff profiles (the picture uses the existing `user.image`) |
| 0018_staff_roster | Role `staff`; `user.can_manage_roster`, `roster_notify`, `roster_reminder`, `calendar_feed_hash`; `roster_duty` (seeded), `roster_series`, `roster_entry`, `unavailability`, `message`, `message_read`, `roster_notice` |
| 0019_sign_in_limits | `sign_in_limit` (sign in code limits); `grants.sql` lets the app delete its old rows |
| 0020_user_fields | `user_field` and enums `user_field_type`, `user_field_record`; `object.user_fields`, `collection_group.user_fields` and `story.user_fields`; each old custom field slot with a label or a value becomes a user field (unlabelled ones retired) with its values moved, then `custom_text_1` to `3` and `custom_date_1` and `2` and the `customFields` setting are removed; public views rebuilt with `website_fields` and `api_fields`, function `public_user_fields`, view `public_user_field`; `website_custom_field_shown` dropped |
| 0021_hazards | Pick list `hazard` (enum value), `lookup.note`, `object.hazard_ids` and `object.hazard_note`, GIN index `object_hazards_idx`. The starting Hazard types come from `sql/seed-hazard-types.sql`, run after the migrations |

## 8. Not built yet

- Attachments on `procedure_event` and `valuation` rows (the design allows a supporting document; today documents go on the object's Attachments tab).
- The Admin statistics dashboard: on the backlog; it would read existing tables and need no new ones.
- Aggregator exports (Trove and similar): out of scope (the Team, 4 December 2026).

Barcode and QR code labels, table views and the date picker add no tables: label settings live in the `labels` setting group, label prints and CSV and JSON exports are written to `audit_log`, and each person's table view is kept in their browser.
