# Sci-Fi sample data (JSON import)

Two files: `sci-fi-objects.json` (the objects, for Import JSON) and `sci-fi-stories.json` (250 more stories for them, for Import stories). Import the objects first.

`sci-fi-objects.json` holds 2,000 invented objects of science fiction fan memorabilia for a new collection called **Sci-Fi**. It is a test file for **Objects**, **Import**, **Import JSON**, in the [Objects JSON format](../../../../docs/object-json.md), version 1.

Films and series are only the subject of the memorabilia. Every title, description, note and story was written for this file; nothing is copied from the works themselves.

## Before you import

1. Use a test installation, never a live collection.
2. Load the hitchhiker sample data first, because the import never creates locations and the file uses its codes: `INTAKE`, `HALL`, `FOYER`, `EXHIB` and `STORE`.

   ```
   docker exec -it collection-mgr cml-seed hitchhiker
   ```

   Or add five active locations with those codes yourself in Settings, Locations.

## Importing

Open **Objects**, **Import**, **Import JSON**, choose the file and press **Upload and check**. The dry run should show 2,000 objects to add, no problems, and the new values it will create. Then import. **Recent JSON imports** can undo it (the objects are marked Deleted, never removed).

## What is in it

| | |
| --- | --- |
| Objects | 2,000, all new (no `number`), all in the collection **Sci-Fi** |
| Status | About 1,535 Accessioned (accession numbers `2025.100.1` onwards and `2026.100.1` onwards, clear of the hitchhiker `2026.1` to `2026.5`) and about 465 Received, waiting in `INTAKE` |
| Arrivals | 96 groups from 36 invented donors, clubs, shops and estates (added as contacts), each with entry and acquisition details and a credit line |
| Franchises | 32, led by Star Trek, Doctor Who, Dune, Star Wars, Back to the Future and Metropolis |
| Kinds | Posters, lobby cards, scripts, action figures, toy and model ships, prop and costume replicas, trading cards, comics, books, fanzines, convention programmes, photographs, signed photographs, concept art, records and videos, lunchboxes, ceramics, badges, tickets, blueprints, games, food packaging, crew items and T-shirts |
| Visibility | Mostly Public; Received objects and some others Private; 25 Restricted (Privacy, Donor condition, Security) with a note |
| Extras | Stories on about 150 objects (Markdown), insurance and market valuations in AUD on about 365, staff notes, inscriptions, condition with notes, and dimensions in mm and g |
| Custom fields | `customFields.text1` Fandom era, `text2` Made by (fan), `date1` Last exhibited. The file keeps the old custom field keys: the hitchhiker loader adds these three as user fields tied to those keys, so Import JSON fills them |

New pick list values the import adds (on a fresh install): object types Model, Poster, Prop or replica, Sound or video recording and Toy or game; materials Cardboard, Electronics, Fibreglass, Resin, Rubber and Vinyl. Every entry note ends with `Sci-Fi sample data (SF-0001)` and so on, so the objects are easy to find.

## Making it again

The file comes from `generate.mjs`, which uses seeded random numbers, so it always produces the same file:

```
node seed/sci-fi/generate.mjs              # from app/collection-mgr
node seed/sci-fi/generate.mjs --count 50 --out /tmp/sci-fi-50.json   # a small file for a quick try
node seed/sci-fi/generate.mjs --seed 42 --out /tmp/other.json
```

## Stories file

`sci-fi-stories.json` holds 250 more invented stories for the Sci-Fi objects, in the [stories JSON format](../../../../docs/stories-json.md), version 1. Import `sci-fi-objects.json` first, then open **Stories**, press **Import stories**, choose the file and press **Upload and check**. The dry run should show 250 stories to add on 250 objects, no problems and no warnings. Then import. **Recent stories imports** can undo it (the stories are retired, never removed).

| | |
| --- | --- |
| Stories | 250, on Accessioned objects only, found by accession number (object numbers are given out at import, so they differ between installations) |
| Objects | 200 that had no story, and 50 that get a second story after the one in `sci-fi-objects.json` |
| Visibility | About 160 Public, the rest Private, and 8 Restricted (Privacy or Donor condition) |
| Text | Markdown with headings, paragraphs and some lists; each names its object in `objectTitle` so the dry run can warn if a story lands on the wrong object |

The stories are built from templates for each kind of object (posters, figures, costumes, tickets and so on) plus general ones, filled in with the object's details and invented people, suburbs, cinemas and clubs. Every word was written for this file; nothing comes from the films or series. Loading the file a second time changes nothing, because a story with the same title as one the object already has is updated, not added again.

Make it again with `generate-stories.mjs`, which reads `sci-fi-objects.json` and uses seeded random numbers:

```
node seed/sci-fi/generate-stories.mjs                                  # from app/collection-mgr
node seed/sci-fi/generate-stories.mjs --count 20 --out /tmp/stories-20.json
```

## Tests

`tests/sci-fi-seed.test.ts` checks the objects file against the schema and runs the import dry run on it with only the five sample locations, so a change that breaks it fails `npm test`. `tests/stories-import.test.ts` does the same for the stories file, as if the objects had been imported.
