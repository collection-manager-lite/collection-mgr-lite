# Sample data

Test and demonstration data for Collection Manager Lite. Most folders hold a `locations.csv` and an `objects.csv` for the `cml-seed` loader; `sci-fi` is a JSON file for **Import JSON** instead.

| Folder | What it holds |
| --- | --- |
| `hitchhiker` | 5 locations and 24 objects of Hitchhiker's Guide to the Galaxy fan memorabilia: accessioned objects on display and in store, an assembly with three parts, a collection group, a restricted object, objects waiting in Intake and objects under review (one approved, one declined). All descriptions are invented for testing. |
| `sci-fi` | 2000 objects of science fiction fan memorabilia (Star Wars, Star Trek, Metropolis, Dune, Doctor Who and 27 more) for a new "Sci-Fi" collection, as an Objects JSON file to load by hand with **Objects**, **Import**, **Import JSON**. Needs the `hitchhiker` locations first. Not used by `cml-seed`. See [sci-fi/README.md](sci-fi/README.md). |

This is a loader for sample data only. To bring in your own collection, use **Import CSV** in the app, which checks the file in a dry run first and can be undone.

## Loading it

In the Docker install (after `docker compose up -d --build`):

```
docker exec -it collection-mgr cml-seed hitchhiker
```

In development, from `app/collection-mgr` with `DATABASE_URL` set (as in `.env`):

```
npm run seed -- hitchhiker
```

You can also pass the full path of your own folder instead of a name.

Running it again is safe: objects already loaded (same `ref`) are skipped. Sample objects carry `Sample data (<ref>)` in their entry note so they are easy to find.

## Pictures for the sample objects

After loading the hitchhiker set and importing the Sci-Fi file, give every sample object a picture:

```
docker exec collection-mgr cml-seed-images     (Docker; then docker compose restart)
npm run seed:images                             (development, from app/collection-mgr)
```

- **Openly licensed stand ins.** [sample-images.json](sample-images.json) matches about 230 Sci-Fi objects to 81 public domain, CC0, CC BY and CC BY-SA pictures on Wikimedia Commons: 1927 *Metropolis* posters and programme pages, *The War of the Worlds* illustrations by Henrique Alvim Corrêa and Warwick Goble, *Flash Gordon*, *Forbidden Planet* and *The Day the Earth Stood Still* posters and stills, plus generic cinema tickets, records, videotapes and mugs. They are stand ins, not photos of the invented objects. Each is downloaded (re-encoded, metadata removed), its caption names the file, author, licence and source page, and its rights statement is set to the licence (added to the rights list when missing).
- **Drawn pictures for the rest.** Every other sample object, and any licensed picture that cannot be downloaded, gets an original card in its theme's colours with an outline of its kind and its title (`src/lib/sample-image.ts`), marked CC0. Nothing in them is copied from any film or series.
- Only sample objects (entry note `Sample data (...)` or `Sci-Fi sample data (...)`) with no media are touched, so running it again is safe. `--drawn-only` skips the downloads.
- The app makes the thumbnail and display sizes in the background after its next start, so restart the container afterwards.

## What it does

1. **Locations.** Each row in `locations.csv` is matched by code, then by name, so locations you already made (such as Intake) just get their code set. Missing ones are added. Parents must be listed before their children. This is the only route that adds locations from a file; the real import never does.
2. **Checks every object row first.** If any row names a location code that does not exist, has no title, or is accessioned without an accession number, nothing is loaded and the problems are listed. This matches the import rule: one bad location rejects the whole batch.
3. **Objects.** Object numbers and receipt numbers come from the usual sequences, using the prefixes in Settings. Objects that arrived together (same person and date) share one receipt. Pick list values (object type, materials, condition, hazard types, entry reason, acquisition method, restricted reason), people and collection groups are matched by name and added when missing. Each object gets its first movement, its procedure history (entry, review, decision, accession) and an audit entry.
4. **User fields.** Adds three sample user fields on objects (Fandom era, Made by (fan) and Last exhibited) only where they are missing. Each is tied to the old custom field column it replaced, so the sample files fill them.

## Columns in objects.csv

| Column | Notes |
| --- | --- |
| `ref` | Your own reference for the row, unique in the file. |
| `status` | `received`, `under_review` or `accessioned`. |
| `accession_number` | Required when accessioned, for example `2026.1.4a`. |
| `title`, `description` | Title is required. |
| `object_type` | Pick list value. |
| `materials`, `subject_tags` | Several values separated by semicolons. |
| `maker`, `date_made` | Free text. |
| `date_made_from`, `date_made_to` | Years, for searching and sorting. |
| `height_mm`, `width_mm`, `depth_mm`, `weight_g` | Always stored in millimetres and grams; shown in the units chosen in Settings. |
| `condition`, `condition_note` | Condition is a pick list value. |
| `hazards`, `hazard_note` | Hazard types separated by semicolons, and handling notes (three sample objects are hazardous). |
| `location_code` | Must already exist (or be in `locations.csv`). |
| `part_of_ref` | The `ref` of the whole object this row is a part of. |
| `collection_group` | Group name. |
| `visibility`, `restricted_reason` | `public`, `private` or `restricted`; restricted needs a reason. |
| `credit_line` | Shown on the website for public objects. |
| `entry_date`, `entry_from`, `entry_reason` | How the object arrived. |
| `decision` | `approved` or `declined` for objects under review. |
| `acquisition_method`, `acquisition_date` | For accessioned objects. |
| `custom_text_1`, `custom_text_2`, `custom_date_1` | Values for the sample user fields Fandom era, Made by (fan) and Last exhibited. |
