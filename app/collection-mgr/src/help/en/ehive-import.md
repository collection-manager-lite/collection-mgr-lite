---
title: Importing from eHive
summary: Bring a collection across from eHive with a CSV report, map its columns and locations, check the dry run, then add images from a zip.
section: Stages
order: 1.7
---
eHive is a hosted cataloguing service used by many small museums. You can bring your eHive records here, and import a newer report later to update them while you run both. Only Admins can import from eHive, because the import can add user fields.

## Before you start

1. **Add your locations** in **Locations**. Imports never create locations.
2. **Make a report in eHive.** Sign in to eHive, open **Total object records** on your dashboard (or search for part of the collection), press **Create Report**, and choose:
   - report type **CSV**
   - the **Detail** view, which has every field, public and private (the Core and Public views leave fields out)
   - **Pipe (|)** as the delimiter for repeating fields
3. When eHive says the report is ready, download it from **Report Downloads**.

Up to 5,000 records go in one import. For a bigger collection, search for part of it in eHive and make a report for each part.

## Import the report

Open **Objects**, press **Import**, then **Import from eHive**, and upload the CSV. You then choose three things and press **Save and check**.

### 1. Columns

Every column of the report is listed with sample values. Choose where each one goes:

- **One of our fields**, such as Title, Description, Materials or Condition. eHive's Object number becomes the **accession number**, kept exactly as written; every object also gets a new object number here.
- **eHive record id**, kept in a user field called "eHive record id" so later imports and images find the object again.
- **Measurements** keeps the text in the dimensions note and also reads the sizes when they are clear, such as `h 120 mm x w 80 mm x d 40 mm`. **Date made** keeps the text and reads the years, such as `c. 1920` or `1920s`.
- **A story**: Significance, Provenance and More from eHive come in as Private stories; About the subject follows the record's visibility.
- **Staff notes**: each column is added as a "Column: value" line.
- **An existing user field**, or a **new user field** named after the column. New fields are made when you save, in the More fields section, and stay off the website and API until you switch them on in **Settings, User fields**.
- **Skip this column**.

Suggestions come from the eHive field names (eHive's labels such as "Medium and materials" or its field ids such as `medium_description`), or from your last eHive import, so a second import needs no new choices. Empty columns are hidden until you tick **Show empty columns**.

### 2. Locations

Each location written in eHive is listed with how many records have it. Choose one of your location codes for each. Records with no location in eHive go to your Intake location unless you choose another. Nothing can be imported until every eHive location has a code.

### 3. Options

- **Repeating values are separated by**: the delimiter you chose in eHive.
- **Visibility of new objects**: match eHive (published records Public, others Private; needs a column sent to "Published in eHive"), everything Private, or everything Public. Your website and open API stay off until you switch them on, so nothing is published by an import.
- **Restricted reason**: records with a restriction in eHive come in as Restricted with this reason, or as Private.
- **Deaccessioned records**: left out, or brought in as Accessioned.
- **Objects already here from an earlier import**: **eHive wins** (mapped fields take eHive's values) or **Only fill empty fields** (keep what is already filled in here).

## Check the dry run and import

After you save, the **dry run** shows how many objects will be added and updated, records left out, values that will be added to pick lists, things worth knowing (a date or size that could not be read, for example) and any problems. Change the choices and save again as often as you like. When it passes, press **Import**: every change goes in together, or none do.

**Undo this import** puts every changed field, location, story and valuation back and marks added objects Deleted. User fields the import made are kept; retire them in **Settings, User fields** if you do not need them.

## Add images

eHive reports do not hold images. After the import, add a zip of images on the import page. Name each file after the accession number (`1987.12.3.jpg`, then `1987.12.3-2.jpg`, `1987.12.3_back.jpg` and so on) or after the eHive record id (`12345.jpg`). The exact name becomes the primary image. Each image takes its record's eHive rights type (for example Creative Commons Attribution), or your default rights statement. Images already on an object are not stored twice. **Take these images off** retires every image the step added.

You can download original size images from eHive while signed in. Keep the file names, or rename them to the accession number, before you zip them.

## Importing again

Import a newer report at any time. Objects are found by their eHive record id, then by accession number, so they are updated rather than added twice. Visibility is only set the first time, so publishing choices you make here are kept. Stories and valuations already here are updated or kept, never added twice. Records removed from eHive are never deleted here.

See also [Exporting and importing JSON](help:json-import) and [User fields](help:settings-user-fields).
