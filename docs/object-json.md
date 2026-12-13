# Objects JSON format, version 1

Export JSON (Objects, Export menu) writes this format and Import JSON (Objects, Import menu) reads it. The same file can go out, be changed by a person, a script or another system, and come back in as an update.

To add stories on their own, see the [stories JSON format](stories-json.md).

The machine readable definition is the JSON Schema at [`app/collection-mgr/src/lib/object-json.schema.json`](../app/collection-mgr/src/lib/object-json.schema.json) (draft 2020-12). Staff can also download it from the Import JSON page (**Download schema**). The import checks every file against it before anything else. This page explains the format; where the two differ, the schema wins.

## The file

```json
{
  "format": "collection-mgr-lite.objects",
  "version": 1,
  "exportedAt": "2026-12-03T22:30:00.000Z",
  "collection": "My Collection",
  "userFieldDefinitions": { "UF-0001": { "record": "object", "name": "Fandom era", "type": "text", "section": "more" } },
  "count": 1,
  "objects": [ { "number": "OBJ-000004", "title": "Tea set", "...": "..." } ]
}
```

| Key | Needed to import | Meaning |
| --- | --- | --- |
| `format` | Yes | Always `collection-mgr-lite.objects`. |
| `version` | Yes | Always `1` for this format. A new version is published only for a change that would break existing files; new optional keys can be added within a version. |
| `objects` | Yes | The objects, in catalogue order (accession number, then object number) on export. |
| `exportedAt`, `collection`, `userFieldDefinitions`, `count` | No | Information about the export. `userFieldDefinitions` lists the object and story user fields (`record` says which). Ignored on import (`customFieldLabels` in older files too). |

## Conventions

- **Units:** dimensions are always millimetres (`heightMm`, `widthMm`, `depthMm`) and grams (`weightG`), whatever the display units in Settings, Regional.
- **Dates:** `YYYY-MM-DD`. Times (`createdAt`, `accessionedAt` and so on) are ISO 8601 in UTC.
- **Names, not ids:** pick list values, collections and contacts appear by name, locations by code. Ids appear only for stories, valuations, media and attachments, and for the collection (read only).
- **Partial updates:** on import a key that is left out leaves that field as it is; `null` (or an empty string) clears it. Unknown keys are refused, so a typo such as `titel` is caught.
- **Read only keys** are written on export so the record is complete, and ignored on import.

## An object

| Key | Type | On import |
| --- | --- | --- |
| `number` | text | Finds the object. A number that is not in the collection is a problem; leave it out to add a new object. |
| `accessionNumber` | text | Finds the object when there is no `number`. A new object with one comes in as Accessioned, without one as Received. Never changed on existing objects. |
| `status` | `received`, `under_review`, `accessioned`, `exited`, `deleted` | Read only. |
| `missing` | true or false | Read only (set by stocktakes). |
| `title` | text | Required for new objects; cannot be cleared. |
| `description`, `maker`, `dateMade`, `creditLine`, `inscription`, `notes`, `restrictedNote` | text | Changeable. `notes` are staff notes, never public. |
| `objectType` | text | Changeable. Object types pick list, matched by name, added if missing. |
| `materials` | list of text | Changeable. Materials pick list, matched by name, added if missing. |
| `tags` | list of text | Changeable. Free text subject tags. |
| `hazards` | list of text | Changeable. Hazard types pick list, matched by name, added if missing. Staff only (never on the website or in the open API). Any hazard shows a warning on the record and a hazard icon on labels. |
| `hazardNote` | text | Changeable. Handling notes for the hazards, staff only. |
| `yearFrom`, `yearTo` | whole number | Changeable. `yearFrom` cannot be after `yearTo`. |
| `dimensions` | `heightMm`, `widthMm`, `depthMm`, `weightG` (numbers), `note` | Changeable, each key on its own. |
| `condition` | `label`, `note`, `date` | Changeable. `label` is from the Condition pick list. |
| `location` | `code`, `name`, `path` | `code` is changeable and must already exist and be active; imports never create locations, and one unknown code holds back the whole file. A change is a move, written to the location history, and the object's parts move too. `name` and `path` (for example `Display Hall > Exhibition Room`) are read only. |
| `collection` | `{ "id", "name" }` or `null` | Changeable by `name`, matched and added if missing. Parts go with their whole. |
| `parent`, `parts` | object numbers | Read only. |
| `visibility` | `public`, `private`, `restricted` | Changeable. `restricted` needs `restrictedReason`. |
| `restrictedReason` | text | Changeable. Restricted reasons pick list. |
| `userFields` | `{ "UF-0001": value }` | Changeable, each key on its own. Keys are the permanent codes of the user fields on objects (Settings, User fields); their names, data types and choices are in `userFieldDefinitions` at the top of the file. Text, long text, dates (YYYY-MM-DD), pick list choices and web links are text; numbers are numbers; a ticked Yes/No is `true`. `null` clears a value. Restricted fields are only exported to, and only changed for, Admins; unknown, restricted (for a User) and retired codes are skipped with a warning. |
| `customFields` | `text1`, `text2`, `text3`, `date1`, `date2` | Only in files made before user fields (10 December 2026). On import each value goes to the user field that replaced that custom field. |
| `entry` | `receiptNumber`, `date`, `reason`, `source`, `note`, `decision`, `decisionNote` | `reason` and `note` are changeable. `date` and `source` (a contact name) are used for new objects only. The rest is read only. |
| `acquisition` | `method`, `source`, `date`, `note`, `titleTransferred`, `accessionedAt` | `method`, `date`, `note` and `titleTransferred` are changeable. `source` is used for new objects only. `accessionedAt` is read only. |
| `exit` | object or `null` | Read only. |
| `media` | list | Read only: id, kind, file name and path inside the media folder, type, size, checksum, width, height, primary, caption, alt text, visibility and rights. The files are not in the JSON; use Settings, Backups for those. |
| `attachments` | list | Read only: id, title, description, file name, path, type, size, checksum, pages and visibility. |
| `stories` | list | A story with an `id` updates that story; without one it is added (needs `title`). Keys: `title`, `storyteller`, `sourceNote`, `markdown`, `visibility`, `restrictedReason`, `sortOrder`, `userFields` (story user fields, keyed and typed as for objects). Stories left out are kept. |
| `valuations` | list | A valuation with an `id` updates it; without one it is added (needs `amount` and `valuedOn`; `currency` defaults to Settings, Regional; `type` to insurance). Keys: `amount`, `currency`, `valuedOn`, `type` (`insurance`, `market`, `replacement`, `other`), `valuer`, `notes`. Valuations left out are kept. |
| `movements` | list of `at`, `from`, `to`, `by`, `reason` | Read only. Location codes, oldest first. |
| `procedures` | list of `type`, `at`, `date`, `by`, `notes` | Read only. Spectrum steps, oldest first. |
| `createdAt`, `updatedAt` | time | Read only. |

## What never leaves the app

Contact details (email, phone and address) are never exported, only names. Image and document files are listed, not included. The export is a staff copy: it includes staff notes and valuations, unlike the public website and open API, so it should be kept as carefully as the collection records.

## Limits and safety

- Up to 5,000 objects and 50 MB per import. A whole collection exports as one streamed file with no limit.
- Every import has a dry run first, runs in one transaction, and can be undone: changed fields, locations, stories and valuations go back, added stories and valuations are retired, and added objects are marked Deleted. Nothing is ever physically deleted.
- Exports, imports and every change they make are written to the audit log.

## Example: an update

```json
{
  "format": "collection-mgr-lite.objects",
  "version": 1,
  "objects": [
    {
      "number": "OBJ-000004",
      "title": "Tea set, \"Infinite Improbability\" pattern (complete)",
      "location": { "code": "HALL" },
      "condition": { "label": "Fair", "date": "2026-12-03" },
      "stories": [{ "title": "How the tea set arrived", "markdown": "Donated after the 1986 convention." }]
    },
    { "title": "Towel hook", "location": { "code": "STORE" } }
  ]
}
```

The first object is updated (title, a move to HALL with its parts, condition and a new story); everything else about it stays as it is. The second has no number or accession number, so it is added as a new Received object.
