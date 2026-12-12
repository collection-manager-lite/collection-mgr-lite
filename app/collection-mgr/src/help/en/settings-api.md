---
title: Open API
summary: Sharing Public objects as data (JSON, IIIF and Dublin Core) with other websites and aggregators, with limits and optional keys.
section: Admin guide
order: 61
---
The open API lets other websites, apps and aggregators read your Public objects as data, for example a council website showing highlights, a researcher's project, or a national aggregator. It is read only: nobody can change your records through it.

## What it shares

Exactly what the public website shows, and nothing else:

- Accessioned objects marked **Public** (and only when every object above them in an assembly is Public too).
- Their Public images in three sizes (and the original only if Media sizes allows it), with each image's rights statement.
- Public stories, as Markdown and as ready to use HTML.
- Public documents, such as PDFs, with their first page preview.
- Public collections, and galleries or displays marked as public display locations.
- User fields only when **Show in the open API** is ticked in Settings, User fields (restricted fields never). Each has its system id, name, type, section and value.

It never shares valuations, people's contact details, staff notes, sources or anything Private or Restricted. Like the website, it reads only the public view, so this cannot be switched on by mistake.

## Turning it on

The API is off when the app is installed. An Admin turns it on with the **Open API** switch at the top of this page, then presses Save. While it is off, every API address answers "not found". The data is live: a change to a Public record shows in the API straight away, without publishing.

![The Open API settings page](screen:open-api)

When it is on, this page shows the API address and links to the **Guide for developers** (a short page you can send to whoever will use it) and the **OpenAPI description**, a standard file that programmers' tools understand.

## Limits

To keep the server responsive, each visitor address can make a set number of requests a minute (60 at install). Anyone with a key gets a higher limit (600 at install). Both can be changed here. A visitor who goes over is asked to wait a few seconds.

## Keys

Keys are optional. Make one for each website or organisation that uses your data: you see how many requests each makes and when it was last used, and you can revoke one without affecting the others.

1. Choose **Make a key** and say who it is for.
2. Copy the key and send it to them securely. It is shown only once; the app keeps only a scrambled copy.
3. They send it with each request in the `X-API-Key` header.

Turn on **Require a key** to allow only people you have given a key to. Revoking a key stops it straight away; it is kept in the list as revoked, never deleted.

## IIIF for image viewers and aggregators

When the API is on, every Public object with Public images also has a **IIIF manifest**, the international standard that image viewers (such as Mirador and Universal Viewer) and many aggregators read. It lists the object's details and one page per image, with each image's rights statement. Paste the manifest address into a IIIF viewer to see the object there.

- One object: `/api/v1/iiif/{object number}/manifest`
- Every object with images: `/api/v1/iiif/collection`

The images are the Large size from Media sizes; there is no zooming image server. Creative Commons and RightsStatements.org licences are passed on in the form IIIF expects; other rights statements show as text.

## Dublin Core for libraries and archives

When the API is on, every Public object is also available as a **Dublin Core** record, the simple standard of 15 elements (title, creator, subject, date and so on) that library catalogues, archives and repositories read. You do not need to do anything: the record is made from the same Public details the website shows.

- One object: `/api/v1/dublin-core/{object number}`
- A list, searched and paged like the objects list: `/api/v1/dublin-core`

The answer is JSON by default. Add `?format=xml` for the XML form (oai_dc) that most library tools expect.

How your fields fill the elements:

| Dublin Core | From |
| --- | --- |
| Title | Title |
| Creator | Maker |
| Subject | Tags |
| Description | Description, then the inscription |
| Publisher | Your organisation name, from Settings, Branding |
| Date | Date made, as you wrote it |
| Type | "PhysicalObject", then the object type |
| Format | Materials, measurements and the measurements note |
| Identifier | Website page (when published), API address, object number and accession number |
| Relation | Collection, the object it is part of, its parts and its IIIF manifest |
| Rights | Object text licence (Settings, Licensing) and credit line |

Contributor, Source, Language and Coverage are left out because there is no matching field. User fields are not included in Dublin Core, even when they are shown in the API, because each collection uses them for different things.

## For developers

The main addresses are `/api/v1/objects` (searchable with `q`, filterable, 20 a page and up to 100), `/api/v1/objects/{number}`, `/api/v1/collections` and `/api/v1/locations`. Use `sort=updated` with `updatedSince` to collect only what changed. Answers are JSON, and any website may call the API from a browser. Records are always current; the `total` of a list and the object counts of collections and locations can be up to a minute behind (set in Settings, Defaults). Each object also links to its IIIF manifest and its Dublin Core record.
