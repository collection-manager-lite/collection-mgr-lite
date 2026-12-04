---
title: Defaults and numbering
summary: Units, date format, week start, time zone, currency, upload limit and object numbers.
section: Admin guide
order: 70
---
These settings control how things are shown and numbered. Changing them never changes stored values.

## Regional defaults

- **Units:** metric (mm, cm, kg) or imperial.
- **Date format:** for example YYYY-MM-DD (2026-12-03). Every date in the app is shown this way, including the date you see in a date field while you edit. The browser's own language settings do not change it.
- **Weeks start on:** Monday, Sunday or Saturday. This is the first column of the calendar that opens when you choose a date. Monday at install.
- **Time zone:** used for all dates and times shown.
- **Currency** for valuations.
- **Upload limit** for each file.

## Choosing a date

Click a date field to open a calendar. Use the month and year lists at the top to jump back quickly, for example to an acquisition in 1952, then click the day. Optional dates have a small cross to clear them. Days after today are greyed out where a date cannot be in the future, such as the date an object arrived.

## Numbering

Every object gets a permanent **object number** when it first arrives, made from the prefix and a running number, for example OBJ-000123. Changing the prefix only affects new objects.

Each arrival gets a **receipt number**, for example R-000045, shared by all the objects that came in together. Its prefix and length are set here too.

**Stocktake numbers** start with `ST-` and use the digits you choose, for example ST-000001. See [Stocktake](help:stocktake).

**Loan numbers** use their own prefixes, `LO-` for loans out and `LI-` for loans in to start, with the number of digits you choose, for example LO-000001. Changing a prefix only affects new loans. See [Loans in and out](help:loans).

Accessioned objects also get an **accession number** in the form Year.Acquisition.Item, for example 2026.3.1. This is the only accession number format for now, so the setting is shown but cannot be changed. Accession numbers brought in by CSV import are kept exactly as written.

## New records

- **Visibility of new records:** Private is the safest default.
- **Flag entries waiting longer than:** entries in Object entry older than this show in amber.
- **Flag valuations older than:** objects whose latest valuation is older than this are counted on the Cataloguing card.

## Tables

- **Rows per page in tables:** how many rows every table shows at first (10, 25, 50 or 100). Each person can choose their own number under any table, and the app remembers it for them. See [Sorting and filtering tables](help:working-with-tables).
- **Refresh dashboard and API counts every:** how long, in seconds, the dashboard numbers and the open API totals (and its collection and location counts) are reused before being counted again. 60 at install. Counting a large collection takes time, so this keeps the dashboard quick; records themselves are always current. Set 0 to count every time.
