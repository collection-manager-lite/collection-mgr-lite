---
title: Exporting and importing JSON
summary: Download full object records as JSON, change them in another program or by hand, and bring the changes back with a dry run first.
section: Stages
order: 1.6
---
JSON is a plain text format that other programs and scripts read easily. Use it when a spreadsheet is not enough: a JSON export holds the whole record, including stories, valuations, image and document details and location history, and the same file can come back in to update your records.

## Export JSON

On **Objects**, press **Export**, then **Export JSON**. Like the CSV export, it includes every object that matches the filters you have chosen, including filters set in the column headings, in catalogue order (accession number, then object number), with no limit on how many. A large collection downloads as one file.

Each object in the file has:

- its numbers, status, title and every catalogue field, with dimensions in millimetres and grams and dates as YYYY-MM-DD, whatever your display settings
- its location (code, name and full path) and collection
- its whole (`parent`) and parts, by object number
- visibility, the Restricted reason and note, and user fields under **userFields**, keyed by their system id such as UF-0001 (their names and types are listed once at the top of the file; restricted fields only in an Admin's export)
- entry, acquisition and exit details, with contacts by name only
- images, audio, video and documents: file names, sizes, captions, rights and visibility. The files themselves are not in the JSON; full backups are in **Settings, Backups**
- stories (as Markdown), valuations, location history and Spectrum steps

The file is a staff copy. It includes staff notes and valuations, so keep it as carefully as you would the collection records. Contact details (email, phone, address) are never included. Every export is recorded in the audit log.

## Import JSON

Open **Objects**, press **Import**, then **Import JSON**.

1. Export the objects you want to change, so the file is in the right format.
2. Change the file in another program, a script or a text editor. You can also write a file from another system, following the schema (press **Download schema** on the Import JSON page).
3. Press **Upload and check**. The file is checked against the format straight away, then you see a **dry run**: how many objects will be updated and added, what changes on each, and any problems listed by object.
4. Fix any problems in the file and upload it again.
5. When the dry run passes, press **Import**. Every change goes in together, or none do.

### How objects are matched

- By **object number** first. A number that is not in the collection is a problem: leave the number out to add the object as new.
- With no number, by **accession number**.
- With no match, the object is **added**. With an accession number it comes in as **Accessioned**; without one it comes in as **Received** in Object entry, and all new arrivals in one file share one receipt number. A new object needs a `title` and a location `code`.

### What an import changes

Only what is in the file changes. Leave a field out to keep it as it is, or set it to `null` (or an empty text) to clear it. Objects that are the same as in the collection are left alone.

- **Catalogue fields**, user fields (restricted ones only when an Admin imports; retired ones are left as they are), entry reason and note, and acquisition method, date and note. Files made before user fields still import: their customFields values go to the user field that replaced each old custom field.
- **Collection**, matched by name and added if missing.
- **Location**, by code only. A change is a move and is written to the location history. Imports never create locations: if any object names a code that does not exist or is retired, nothing is imported until the file is fixed.
- **Visibility**. Restricted needs a `restrictedReason`.
- **Pick list values** (object type, materials, condition and so on) are matched by name and added if missing.
- **Stories and valuations**: one with an `id` updates that story or valuation, one without an `id` is added. Stories and valuations left out of the file are kept, never removed.

Parts go with their whole: moving an assembly, or changing its collection, does the same to its parts unless the file lists the part itself.

Some things are **read only** and are ignored on import: status, the object and accession numbers of existing objects, the whole and its parts, images, documents, location history and Spectrum steps. Use the actions on the record page for those, so each step is recorded properly. Deleted and Exited objects cannot be changed.

Up to 5,000 objects and 50 MB can go in at a time. For more, filter the Objects list before exporting, or split the file.

## Undo

If an import went wrong, open it from **Recent JSON imports** and press **Undo this import**. Every changed field, location, story and valuation goes back to how it was, added stories and valuations are retired, and added objects are marked **Deleted**. Nothing is erased. A location is put back only if the object has not been moved again since. Pick list values and collections the import added are kept.

To add stories on their own, from a file that names each story's object, see [Importing stories](help:story-import).

See also [Importing and exporting CSV](help:csv-import) and [Working with tables](help:working-with-tables).
