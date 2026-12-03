---
title: Importing and exporting CSV
summary: Adding many objects at once from a spreadsheet, with a dry run before anything is saved, and downloading your records as a spreadsheet.
section: Stages
order: 1.5
spectrum: Object entry
---
Use CSV import to bring in a spreadsheet of objects, for example an old catalogue or a box of new arrivals. Open it from **Objects** or **Object entry** with **Import CSV**.

## Steps

1. Press **Download template**. It lists every column the import understands, with an example row. Your own column headings work too; they are matched for you.
2. Fill it in with one object per row and save it as CSV (in Excel: File, Save As, **CSV UTF-8**).
3. Choose what is in the file:
   - **Existing collection:** objects you already own. They come in as **Accessioned** and keep their accession numbers exactly as written.
   - **New arrivals:** objects just received. They come in as **Received** in Object entry and share one receipt number.
4. Press **Upload and check**. Nothing is saved yet: you see a **dry run** with any problems listed by row and a preview of the first rows.
5. Fix any problems in the file and upload it again, or change which column fills which field and press **Check again**.
6. When the dry run passes, press **Import**. Every row goes in together, or none do.

Every imported object gets a new object number.

## Locations must already exist

Each row needs a `location_code`, such as `STORE-A`, from the codes in Locations. **Imports never create locations**, for Admins or Users, so the location tree stays tidy. If any row names a code that does not exist, or a retired location, the whole file is held back and the rows are listed. Fix the codes, or ask an Admin to add the locations first, then upload again.

## What is matched or added

- **Pick list values** (object type, materials, condition, acquisition method, entry reason, restricted reason) are matched by name, ignoring capitals. New values are added to the list.
- **Collections** are matched by name and added if missing.
- **Source** (donor or vendor) is matched to an existing person or organisation by name, or added.
- **Materials** and **subject tags** can hold several values separated by semicolons.
- **Measurements** use the units in Settings, Defaults (the template headings show them).
- **Custom fields** appear as columns once an Admin has labelled them.
- **Visibility** is Public, Private or Restricted; empty uses the default from Settings. Restricted rows need a restricted reason.

## Common problems

- An accession number already used by another object, or used twice in the file.
- Dates not written as YYYY-MM-DD.
- A missing title or location code.

## Undo an import

If an import went wrong, open it from **Recent imports** and press **Undo this import**. Every object it added is marked **Deleted** (nothing is erased) and its accession numbers are freed, so you can fix the file and import it again.

Images are not part of the CSV import yet; add them on each object's Media tab.

## Export to CSV

On **Objects**, press **Export CSV** to download every object that matches the filters you have chosen (all pages, not only the one on screen). With no filters it downloads the whole collection; choose **All** to include objects still in Object entry and objects that have left.

The file has the same columns as the import template, plus object number, status and location name, so you can open it in a spreadsheet or bring it back in. Valuations are not included. Every export is recorded in the audit log.
