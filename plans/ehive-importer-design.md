# eHive Importer: Design (v1.0)

Built 11 December 2026 from this design, before a real eHive report was available (the Team decided to build from the spec). What was built differs from the draft only where section 10 says so. Drafted 11 December 2026 at the Team's request. Read with [design-plan-v1.0.md](design-plan-v1.0.md), [data-model.md](data-model.md) and [docs/object-json.md](../docs/object-json.md).

## Answer

Build the eHive importer as a translator in front of the JSON import we already have, not as a new import engine. An Admin uploads the eHive **detail CSV report** (which holds every field, public and private), maps its columns and its free text locations once, and the importer turns each eHive record into a version 1 objects JSON record that runs through the existing dry run, one transaction upsert and Undo. Images come in as a second, separate step: either an images zip (the existing matching rules) or, for public records, a download through the eHive API using the museum's own API keys.

Three reasons support this:

1. **The CSV report is the only complete way out of eHive.** The eHive API returns public records and public fields only, so it cannot carry acquisition, valuation, conservation or location data. The account owner's detail report can.
2. **Reusing the JSON import keeps every rule we already enforce.** Locations by code only, pick lists and collections matched by name, user fields by `UF-xxxx` code, logical deletes, the audit log and Undo all come for free, and a re-run is just another upsert.
3. **Splitting images from records keeps both steps safe.** Records import in one transaction in seconds; images are slow, can fail one by one and come from two possible sources, so they run as their own resumable background job that never rolls back the records.

The rest of this document gives the supporting detail.

## 1. How data gets out of eHive

eHive (Vernon Systems, Auckland) offers four ways out. Only the first is complete.

| Route | What it carries | Limits | Use in the importer |
| --- | --- | --- | --- |
| **Reports: CSV, Excel (XLS), XML, PDF** | Account owner picks records (all, a search, or one) and a view: Core, **Detail (all fields)** or Public. Repeating fields are joined with a chosen delimiter (comma, pipe, new line or `<br/>`). Generated in the background, downloaded from Report Downloads. | No image files. Exact column headings not documented publicly (to confirm from a real file). | **Primary source for records.** Ask for CSV, Detail view, pipe delimiter. |
| **REST API v2** (`https://ehive.com/api/v2/...`) | `GET /accounts/{accountId}/objectrecords` with `offset` and `limit`; each record has `objectRecordId`, `fieldSets` (identifier plus label and value attributes) and `mediaSets` (image sizes as URLs). | OAuth 2 client credentials from the account's **Edit My Profile, API Keys** (client id, client secret, tracking id). **Returns public fields of public records only.** Image size is capped by the account's "Public access image resolutions by rights" setting (800 x 800 by default, full size for Public Domain). The account can switch API access off. Keys stop working 90 days after a subscription lapses. | **Images for public records**, and a fallback for museums that cannot run a report. |
| **OAI-PMH** (Dublin Core) | Public records only, for aggregators such as Trove and DigitalNZ. | Dublin Core is too thin for a migration. | Not used. |
| **Original image download in the eHive web app** | Logged in users can view and download original size images, one at a time. | Manual. | Fallback for private records' images, packed into an images zip by hand. |

Sources: [eHive API authentication](https://developers.ehive.com/authentication), [object record methods](https://developers.ehive.com/api/rest_api_methods/object_records?cpid=7_2), [object record structure](https://developers.ehive.com/object-records/) ("The API currently returns only public fields"), [create a report](https://help.ehive.com/create-a-report.htm), [CSV reports](https://help.ehive.com/csv-reports.htm), [record and file settings](https://help.ehive.com/record-and-file-settings.htm), [technical specifications](https://info.ehive.com/technical-specifications/) (exports in CSV, XLS, XML or PDF at any time), [release history](https://info.ehive.com/about/release-history/).

**Terms.** eHive says customers can export their data at any time, and API access is granted by the account holder through their own keys. The importer only ever acts for the museum that owns the account, with its own export file or its own keys, so it reads the museum's own data. It does not scrape eHive pages and does not harvest other accounts. We name eHive factually and use no eHive or Vernon Systems logos. A courtesy note to Vernon Systems before we promote the feature is recommended (see open questions).

## 2. The user flow in the staff app

**Where:** Objects, Import menu, **Import from eHive**. Admin only, because the importer can create user fields and pick list values and maps locations (both Admin tasks today). A help topic "Moving from eHive" ships with it.

**Before starting** (shown as a checklist on the first page, with links to eHive help):

1. Here, set up every location you need in Locations first (imports never create locations).
2. In eHive, select Total object records, Create Report, CSV, **Detail** view, delimiter **Pipe (|)**, and download it.
3. Optional: in eHive, Edit My Profile, API Keys, copy the three keys if you want public images fetched for you.

**Steps:**

| Step | What the person sees | Reuses |
| --- | --- | --- |
| 1. Upload | Drop the eHive CSV (UTF-8 or Windows-1252, detected). Up to 5,000 records or 50 MB per file, as JSON import; bigger collections export in parts by search. | `import_batch`, file limits |
| 2. Columns | A table of every eHive column with a sample value and a proposed target: one of our fields, an existing user field, **new user field** (name, type and section suggested), **append to Staff notes**, a **story**, or **skip**. Known eHive headings are pre-mapped (section 3). Empty columns are hidden. The mapping is saved and offered next time. | user field rules |
| 3. Locations | Every distinct eHive "Current location" value, with its record count, beside a picker of existing location codes. A value can also go to the Intake location. Import cannot continue until every value has a target. Saved for re-runs. | location by code rule |
| 4. Options | Visibility (default: match eHive, see section 4), what to do with deaccessioned records, the re-run policy (section 6) and the rights statement for records with none. | Settings defaults |
| 5. Dry run | The existing JSON dry run: per object, new or updated, each changed field, warnings (unparsed measurements, duplicate numbers, unknown pick list values that will be added) and problems that block the file. | `planImport` |
| 6. Import | One transaction in the background; the batch page shows counts and an **Undo** button. | `applyPlan`, `undoJsonImport` |
| 7. Images | Two choices on the finished batch: **Upload images zip** or **Fetch public images from eHive**. Runs as its own media batch with progress, per image errors and its own Undo. | images zip matcher, media jobs |

A phone layout is not needed beyond what the import pages already do: this is a desk task.

## 3. Field mapping

eHive object number becomes our **accession number**, kept exactly as written, as CSV import already does for legacy numbers. Every imported object gets a new permanent object number from our sequence. The eHive record id goes into a system created user field **eHive record id** (text, More fields section, not on the website or API) so re-runs and image matching never depend on a number a person can edit.

### What is known about the column headings

A web search (the Team, 11 December 2026) found no published sample of an eHive Detail CSV: no eHive help page, GitHub repository, open data portal or other vendor's migration guide shows one. What eHive's field help does publish is each field's label and its **Field ID**, the system name used in searches and in the API (for example `medium_description: copper`). The CSV headings are expected to be one or the other, so the importer recognises a column by **either the label or the Field ID**, ignoring case, spaces, slashes and punctuation, and the Admin confirms or changes every match in step 2.

| Label in eHive | Field ID | Visibility in eHive | Limit and format |
| --- | --- | --- | --- |
| Object number | `object_number` | Public | Text, 50 characters. eHive suggests up to four parts separated by full stops (`BFM.2017.26.3`) and a range for parts (`BFM.2017.26.3.1-4`). |
| Name/title | `name` | Public | Text, 1,000 characters, often "Noun, qualifier" (`Tin, Baking Powder`). |
| Public description (About this object) | `web_public_description` | Public | Text, 65,000 characters. |
| Brief description | `brief_description` | **Private** | Text, 65,000 characters. |
| Creator (or Maker), Creator role | `primary_creator_maker`, `primary_creator_maker_role` | Public | Held together as one field set. |
| Date made | `date_made` | Public | Free text. |
| Period | `period` | Public | Pick list, 200 characters. |
| Place made | `place_made` | Public | Pick list, 200 characters. |
| Medium and materials | `medium_description` | Public | Text, 1,000 characters, **one material per line**, sometimes as a hierarchy (`organic, processed material, textile, silk`). |
| Measurements | `measurement_description` | Public | Text, 1,000 characters, eHive's recommended form is `h 295 mm x w 22 mm` or `h 13 mm x w 35 mm x d 10 mm` (also `l` for length). |
| Accession date | `accession_date` | **Private** | Text, 40 characters, YYYY-MM-DD recommended but not enforced. |

Consequences for the build:

- **Materials:** split on new lines and on the report's repeating delimiter. For a hierarchy, keep only the last term (`silk`) as the pick list value, and keep the full text in a Materials note user field, so nothing is lost.
- **Measurements:** the parser targets eHive's own `h ... x w ... x d ...` pattern with `mm`, `cm` or `m`, and `l` as length (stored as width when no width is given, with a warning). Anything else stays as text in the dimensions note.
- **Accession date:** parsed when it is YYYY-MM-DD, YYYY-MM or YYYY; any other text goes to Staff notes with a warning.
- **Object number ranges** such as `BFM.2017.26.3.1-4` are kept as written; the dry run flags them as "a range, possibly a set of parts".
- **Fixture:** the test fixture is a synthetic CSV with headings by label and a second copy by Field ID, so both forms are covered until a real file confirms which eHive uses.

Sources: eHive field help for [Object number](https://help.ehive.com/field-help/object/object-number.htm), [Name/title](https://help.ehive.com/field-help/object/name.htm), [Public description](https://help.ehive.com/field-help/object/web-public-description.htm), [Brief description](https://help.ehive.com/field-help/object/brief-description.htm), [Creator](https://help.ehive.com/field-help/object/primary-creator-maker.htm), [Period](https://help.ehive.com/field-help/object/period.htm), [Place made](https://help.ehive.com/field-help/object/place-made.htm), [Medium and materials](https://help.ehive.com/field-help/object/medium-description.htm), [Measurements](https://help.ehive.com/field-help/object/measurement-description.htm), [Accession date](https://help.ehive.com/field-help/object/accession-date.htm); [report types](https://help.ehive.com/report-types.htm); [API object record structure](https://developers.ehive.com/object-records/).

### Core and detail fields

| eHive field | Our field | Notes |
| --- | --- | --- |
| Object number | `accessionNumber` | Match key on re-runs (after eHive record id). A blank or duplicate number is a problem in the dry run. |
| eHive record id (column A of reports) | user field "eHive record id" | Created on first import. |
| Name/title | `title` | Required. Falls back to Object type plus number if blank, with a warning. |
| Public description (About this object) | `description` | |
| Brief description | `description` when Public description is empty, otherwise new user field (long text) | |
| Object type | `objectType` | Pick list, matched by name, added if missing. |
| Classification, Collection type, Controlling institution, Dublin Core | new user fields (text) | Suggested, Admin can skip. |
| Creator (or Maker), Creator role | `maker` as "Name (role)" | Repeating values joined with "; ". |
| Other maker, Other maker role | appended to `maker` | |
| Date made | `dateMade` (text as written), `yearFrom` and `yearTo` when the text holds a clear year or range | "c. 1920", "1920s", "1920-1935" parse; anything else stays text only with a warning. |
| Period, Place made, Place notes, Production notes | new user fields | Period and Place made suggested as "show on website" because eHive shows them publicly. |
| Medium and materials | `materials` | Split on the delimiter, pick list matched by name, added if missing. |
| Technique, Style and iconography, Physical characteristics, Language, Mounting and framing | new user fields | |
| Inscription and marks | `inscription` | |
| Measurements | `dimensions.note` always; `heightMm`, `widthMm`, `depthMm`, `weightG` only when the text is unambiguous ("H 120 x W 80 x D 40 mm", "12 x 8 cm") | Converted to mm and g. Never guessed; unparsed values are a warning, not a problem. |
| Item count, Item count notes, Part ID number, Part description | new user fields | Parts in eHive are text, not records, so no assembly is built (open question). |
| Significance | a **story** titled "Significance", Private | Narrative text suits a story. |
| Subject and association description | a **story** titled "About the subject", visibility follows the record (it is public in eHive) | |
| Subject and association keywords | `tags` | |
| Named collection | `collection` by name | Matched or added. |
| Credit line | `creditLine` | |
| Current location, Place mark, General location notes | `location.code` through the step 3 mapping; Place mark and notes to Staff notes | |
| Location history (date, notes) | appended to Staff notes under "eHive location history" | Our `movement` table is written only by real moves, so history is kept as text. |
| Related objects, Related object notes, type | new user field (long text) | Related records may not be imported yet; no links made. |
| Other name/title, Other number (with types) | new user fields | |
| General notes | `notes` (Staff notes) | |
| Catalogued date, Cataloguer | appended to Staff notes | Our audit log records who imported. |
| Accession date | `acquisition.date` | |
| Type specific fields (Art, Library, Natural science, Archaeology, Archives, Photography) | new user fields, offered only when the column has values | Each becomes a user field so nothing is lost. |

### Acquisition, administration, conservation and valuation (private in eHive)

| eHive field | Our field | Notes |
| --- | --- | --- |
| Acquisition notes | `acquisition.note` | |
| Provenance (date, details, person, place) | a **story** titled "Provenance", Private, one paragraph per provenance entry | |
| Acquisition valuation, price local, price foreign | a valuation of type `market` dated on the Accession date when present | |
| Funder, Funding amount, Funding type | new user fields | |
| Record status, Legal or ownership status, Restriction type | new user fields | Restriction type is also offered as the trigger for Restricted visibility. |
| Rights type, owner, start and expiry dates, notes | rights statement on images (below); owner, dates and notes to new user fields | |
| Loan in details, Loan out details, Exhibition history | appended to Staff notes | eHive loans are text, so no `loan` rows are created. |
| Deaccession fields | see section 4 | |
| Research and attribution, Comments, General flag, General notes admin | appended to Staff notes or new user fields, Admin's choice | |
| Condition keyword, notes, date | `condition.label`, `condition.note`, `condition.date` | Latest entry only; earlier entries appended to the condition note. Condition person and part appended. |
| Risk and handling details | new user fields | Feeds the object handling (hazard flag) feature when it is built. |
| Proposed and completed treatment fields | appended to Staff notes under "Conservation" | |
| Valuation history (type, method, value, valuer, date, foreign currency, notes) | one `valuation` per entry: `type` insurance when eHive says insurance, else `market` for appraisal, `replacement` for replacement, otherwise `other`; `currency` from Settings, Regional unless a foreign currency is given | Latest valuation fields are ignored because they are derived from the history. |

### Rights and Creative Commons

eHive sets one rights type per record. It becomes the rights statement of every image imported for that record. Matched by licence code, added by label if missing:

| eHive rights type | Our rights statement |
| --- | --- |
| Public domain (PD) | Public Domain Mark |
| No rights reserved (CC0) | No rights reserved (CC0) |
| CC-BY, CC-BY-SA, CC-BY-ND, CC-BY-NC, CC-BY-NC-SA, CC-BY-NC-ND | the matching Creative Commons 4.0 statement (version to confirm, open question) |
| All Rights Reserved | All rights reserved |
| Copyright status unknown, Orphaned work | Copyright undetermined |
| none | the default from Settings, Licences and rights, or the step 4 choice |

## 4. Status, visibility and deaccessioned records

- **Status.** A record with an object number comes in as Accessioned with that accession number (JSON import rule). A record with no object number comes in as Received and is listed in the dry run.
- **Visibility (default: match eHive).** Published eHive records become Public, private and draft records Private, and records with a Restriction type become Restricted with an Admin chosen reason. This is safe because the website and API are off at install, so nothing reaches the public until the Admin switches them on. The step 4 option "Bring everything in as Private" remains for cautious users.
- **Images.** Each image takes its record's visibility, our existing rule, unless eHive marked it "Account users only", which makes it Private.
- **Deaccessioned records.** eHive records with a deaccession date or status are skipped by default and listed, because JSON import cannot complete an exit. Recommended later option: import them and complete the exit with the eHive reason, method, date, authoriser and recipient, written as a normal exit event. Open question.

## 5. Images

Images run as a **media batch** after the records batch, in a pg-boss job that is throttled, resumable and safe to re-run.

**Source A: images zip** (any record, public or private). The existing images zip matcher, keyed on the accession number: `1987.12.3.jpg`, then `1987.12.3-2.jpg`, and also on the eHive record id (`12345.jpg`) for files saved from eHive. Up to 500 MB per zip, several zips allowed.

**Source B: fetch from eHive** (public records only). The Admin pastes the client id, client secret and tracking id. The job pages through the account's records (100 at a time, one request a second), matches each by eHive record id, and downloads the largest size in each media set, in eHive order (first becomes primary). Keys are held encrypted for the length of the batch only, like the SMTP password, then wiped. The page tells the Admin that images arrive at eHive's public resolution (800 pixels unless the account allows full size by rights type) and that private records' images need Source A.

**Both sources:** originals are stored by SHA-256 as today, so an image already on the object is skipped, which makes re-runs cheap and safe. Captions and image titles from eHive go to `caption`; `alt_text` is left blank with a reminder. Derivatives build through the existing media jobs. One bad image is reported and never stops the batch. Undo retires the media rows the batch added (logical delete); files stay until a backup tidy.

PDFs, audio and video attached in eHive are listed as not imported in v1 (open question).

## 6. Re-runs, running both systems and updates

- **Matching:** eHive record id user field first, then accession number. Records matched by neither are added.
- **Policy (step 4):** **eHive wins for mapped fields** is the default (the Team decided, 11 December 2026), because eHive is still the system of record while a museum runs both. **Only fill empty fields** is the other choice, for once staff are editing here. Either way, unmapped fields and anything edited only here are never touched, and the dry run lists every change before it happens.
- **Records gone from eHive** are never deleted here; the dry run lists them as "not in this file".
- **Stories and valuations** created by the importer carry a fixed title or eHive date so a re-run updates them rather than adding duplicates (story match by title already exists).
- **Running both:** a museum can re-export from eHive weekly and re-import, then switch to "Only fill empty fields", then stop. There is no live two way sync, and nothing is ever written back to eHive.

## 7. Errors and safety

| Situation | Result |
| --- | --- |
| Unmapped location value | Blocks the import until mapped (step 3), as for every import. |
| Blank or duplicate eHive object number in the file | Problem on that record; the whole file is held back, as JSON import does. |
| Accession number already used by an object here | The record matches that object and updates it, as JSON import does; the dry run lists it as an update. |
| Column type mismatch for a user field (a date that is not a date) | Warning; value goes to Staff notes instead. |
| Unknown file, wrong delimiter, Core or Public view instead of Detail | Refused at upload with a plain message saying which report to make. |
| eHive API 401 or keys disabled | Media batch pauses with "Check the API keys"; records already imported are unaffected. |
| Image download fails | Listed per image; Retry failed images button. |

Every batch is in the audit log; records Undo restores changed fields and marks added objects Deleted; media Undo retires added images. Nothing is physically deleted.

## 8. Build notes

- **New module** `src/lib/server/import-ehive.ts`: reads the CSV, applies the saved column and location mappings, and returns version 1 objects JSON, plus an eHive id map for images. It calls `planImport` and `applyPlan` unchanged, except for one addition: matching by a named user field value before the accession number.
- **New module** `src/lib/server/import-ehive-media.ts` for the media batch (zip and API sources).
- **Schema:** `import_batch.mode` gains `ehive` and `ehive_media`; saved mappings live in a new setting group `imports` (`ehive.columns`, `ehive.locations`). No new tables. Update [data-model.md](data-model.md) in the same commit.
- **XLSX:** CSV only in v1. If XLSX support is wanted later, use an MIT licensed reader (exceljs); avoid anything incompatible with AGPL-3.0.
- **Docs and help:** help topic "Moving from eHive", [docs/getting-started.md](../docs/getting-started.md) (bootstrapping data) and an ADR for "imports translate into objects JSON".
- **Tests:** a fixture eHive detail CSV (synthetic, never a museum's real data in the repo), parsers for dates and measurements, and a re-run test that changes nothing the second time.

## 10. As built (11 December 2026)

- **Where:** Objects, Import, Import from eHive (Admins only): `/admin/import/ehive`, `src/lib/ehive.ts` (field list, recognition, parsers, converter), `src/lib/server/import-ehive.ts` (batches, mapping, dry run, images), help topic `ehive-import`, [ADR 0018](../docs/adr/0018-imports-from-other-systems-translate-to-objects-json.md).
- **Mapping:** every column can go to one of 38 fixed targets (the import field layout), an existing user field, or a new user field (text, long text, number or date) named after the column. The last saved eHive mapping is offered again instead of a settings group, so no new setting was needed.
- **Re-runs:** visibility is set on the first import only, so publishing choices made here survive a re-run. Valuations with the same date and amount are not added twice.
- **Images:** zip only. Fetching public images through the eHive API is **not built**: it cannot be tested without a museum's API keys, and the zip covers public and private records alike.
- **Not built yet:** XLSX reports, eHive acquisition records, PDFs and audio from eHive, completing exits for deaccessioned records (they are left out, or brought in as Accessioned).
- **Tests:** `tests/ehive.test.ts` (parsers, recognition by label and Field ID, converter, image matching) and `tests/ehive-import.db.test.ts` (upload to Undo against a real database).

## 9. Open questions

1. **A real eHive detail report.** eHive does not publish its report column headings, and a web search found no public sample (11 December 2026); the importer matches by label or Field ID meanwhile (section 3). The column mapping must be checked against a real Detail CSV (and ideally the XML) from a friendly museum, with permission, before building. Can the Team obtain one?
2. ~~Re-run default.~~ Decided: eHive wins for mapped fields by default (the Team, 11 December 2026).
3. **Deaccessioned records.** Skip (recommended for v1) or import and complete the exit?
4. **Private images.** Ask Vernon Systems whether they provide a bulk media export for a departing or dual running customer, or accept manual download plus zip?
5. **Courtesy note to Vernon Systems** before promoting the feature, as with Collections Trust?
6. **Creative Commons version.** eHive labels do not give a version; map to 4.0, or add the 3.0 statements?
7. **eHive parts and related objects.** Keep as text (recommended) or try to build assemblies from Part ID numbers?
8. **Acquisition records.** eHive has a separate acquisition record type (sources, dates). Include it in v1 to fill acquisition source contacts, or leave for later?
