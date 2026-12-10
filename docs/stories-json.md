# Stories JSON format, version 1

Import stories (on the Stories page, and in the Objects Import menu) reads this format. It adds stories to objects that are already in the collection, or updates their stories. The objects themselves never change.

The machine readable definition is the JSON Schema at [`app/collection-mgr/src/lib/stories-json.schema.json`](../app/collection-mgr/src/lib/stories-json.schema.json) (draft 2020-12). Staff can also download it from the Import stories page (**Download schema**). The import checks every file against it before anything else. This page explains the format; where the two differ, the schema wins.

To change many objects at once, including their stories, use the [Objects JSON format](object-json.md) instead.

## The file

```json
{
  "format": "collection-mgr-lite.stories",
  "version": 1,
  "createdAt": "2026-12-05T00:00:00.000Z",
  "collection": "Sci-Fi",
  "count": 1,
  "stories": [
    {
      "accessionNumber": "2025.100.1",
      "objectTitle": "Tea set",
      "title": "Sunday afternoons",
      "storyteller": "The donor's daughter",
      "sourceNote": "From an email to the museum.",
      "markdown": "## Sunday afternoons\n\nThe set came out only for visitors.",
      "visibility": "public"
    }
  ]
}
```

| Key | Needed to import | Meaning |
| --- | --- | --- |
| `format` | Yes | Always `collection-mgr-lite.stories`. |
| `version` | Yes | Always `1` for this format. A new version is published only for a change that would break existing files. |
| `stories` | Yes | The stories, at least one and at most 5,000. |
| `createdAt`, `collection`, `count` | No | Information about the file. Ignored on import. |

The file can be up to 20 MB. Unknown keys are refused, so a typo such as `titel` is caught.

## A story

| Key | Type | On import |
| --- | --- | --- |
| `objectNumber` | text | Finds the object, for example `OBJ-000123`. A number that is not in the collection is a problem. |
| `accessionNumber` | text | Finds the object when there is no `objectNumber`, ignoring capitals. Every story needs one of the two. |
| `objectTitle` | text | Optional check. The dry run warns when it differs from the object's title. Never changes the object. |
| `id` | whole number | Optional. Updates that story, which must belong to the object (ids come from Export JSON). |
| `title` | text | Needed for a new story. Without an `id`, a story with the same title as one the object already has (ignoring capitals) updates that story. |
| `storyteller` | text | Optional. Shown with the story, for example "As told by the donor's granddaughter". |
| `sourceNote` | text | Optional. Where the story came from. Staff only, never published. |
| `markdown` | text | The story as Markdown: `##` headings, paragraphs, `-` lists, `**bold**`, `*italics*`, links and quotes. |
| `visibility` | `public`, `private`, `restricted` | New stories are Private when it is left out. A story is published only when it and its object are both Public. |
| `restrictedReason` | text | Needed for Restricted. Restricted reasons pick list value, matched by name, added if missing. |
| `sortOrder` | whole number | Optional order on the record, lowest first. New stories without one go after the object's other stories. |
| `userFields` | `{ "UF-0007": value }` | Optional story user field values keyed by their permanent code (Settings, User fields), typed as in [object-json.md](object-json.md). `null` clears a value. Unknown, retired and (for a User) restricted codes are skipped with a warning. |

On an update, only the keys in the file change; `null` (or an empty string) clears `storyteller` and `sourceNote`.

## Rules

- **Objects must exist.** If any story names an object that cannot be found, or a Deleted or Exited object, nothing is imported until the file is fixed.
- **One change per story.** Two stories in the file cannot give the same object the same title, or change the same story.
- **Running a file twice changes nothing**, because each story is matched by `id` or title and identical stories are left alone.
- **Dry run first.** Upload shows how many stories will be added and updated, warnings (such as an `objectTitle` that does not match) and problems listed by story number. Nothing is saved until Import is pressed, and then everything goes in together or nothing does.
- **Undo** retires added stories and puts changed stories back. Nothing is deleted.
