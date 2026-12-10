---
title: Importing stories
summary: Add many stories at once from a JSON file, matched to objects by object number or accession number, with a dry run first.
section: Stages
order: 1.7
---
Use **Import stories** when you have many stories to bring in at once, for example oral histories typed up by volunteers or stories kept in another system. Open **Stories** in the menu and press **Import stories**, or open **Objects**, press **Import**, then **Import stories**. Both staff roles can import stories.

## The file

A stories file is a JSON file with `"format": "collection-mgr-lite.stories"` and `"version": 1`, and a list of `stories`. Press **Download schema** on the Import stories page for the full definition, or open **What a stories file looks like** on that page for an example.

```json
{
  "format": "collection-mgr-lite.stories",
  "version": 1,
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

Each story has:

- `objectNumber` or `accessionNumber` to name its object. With both, the object number is used.
- `objectTitle` (optional), a check for people reading the file. The dry run warns when it differs from the object's title, in case a number is wrong.
- `title`, needed for a new story.
- `storyteller` and `sourceNote` (optional). The source note is for staff only.
- `markdown`, the story text. Headings start with `##`, lists with `-`, and `**bold**` and `*italics*` work as in the editor.
- `visibility`: `public`, `private` or `restricted`. New stories are Private when it is left out. Restricted needs a `restrictedReason`, matched by name in the Restricted reasons pick list and added if missing.
- `sortOrder` (optional). Without it, new stories go after the object's other stories.
- `userFields` (optional): story user field values keyed by their system id, such as `{ "UF-0007": "Recorded 2026-03-14" }`. The ids are listed in Settings, User fields. `null` clears a value. Unknown, retired and (for a User) restricted ids are skipped with a warning.

## How stories are matched

- Stories are only added to objects that are **already in the collection**. If any story names an object number or accession number that cannot be found, or a Deleted or Exited object, **nothing is imported** until the file is fixed.
- A story with an `id` (from Export JSON) updates that story.
- Without an `id`, a story with the **same title** as one the object already has (ignoring capitals) updates that story instead of adding a second copy. So loading the same file twice changes nothing.
- Any other story is **added**.
- The objects themselves never change, and stories that are not in the file are kept.

## Steps

1. Press **Upload and check**. The file is checked against the format straight away.
2. Read the **dry run**: how many stories will be added and updated, on how many objects, any warnings, and any problems listed by story number.
3. Fix any problems in the file and upload it again.
4. When the dry run passes, press **Import**. Every story goes in together, or none do.

Up to 5,000 stories and 20 MB can go in at a time.

## Undo

Open the import from **Recent stories imports** and press **Undo this import**. Stories it added are retired, and stories it changed go back to how they were. Nothing is deleted. Restricted reasons the import added are kept.

See also [The Stories page](help:stories), [Stories on an object](help:object-stories) and [Exporting and importing JSON](help:json-import).
