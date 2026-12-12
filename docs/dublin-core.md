# Dublin Core in the open API

When the open API is switched on (Settings, Open API), every Public object is also available as a Simple Dublin Core record: the 15 elements of the [DCMI Element Set 1.1](https://www.dublincore.org/specifications/dublin-core/dces/). It reads the same public views as the rest of the API, so nothing Private or Restricted, no valuations and no contact details can appear. The decision is in [ADR 0019](adr/0019-dublin-core-in-the-open-api.md) and the code in `app/collection-mgr/src/lib/server/dublin-core.ts`.

## Addresses

| Address | Gives |
| --- | --- |
| `/api/v1/dublin-core/{number}` | One object, for example `/api/v1/dublin-core/OBJ-000123` |
| `/api/v1/dublin-core` | A page of objects. Takes the same `q`, `type`, `maker`, `collection`, `hasImages`, `updatedSince`, `sort`, `page` and `pageSize` as `/api/v1/objects` |

Each object in `/api/v1/objects` also carries `links.dublinCore`.

## Formats

- **JSON-LD** (the default). Each element present is a list of strings; empty elements are left out. `@context` maps the plain keys to `http://purl.org/dc/elements/1.1/`, and `@id` is the object's API address.
- **oai_dc XML** with `format=xml`, or with an `Accept` header that asks for XML and not JSON (`Accept: application/xml`). Each record is an `oai_dc:dc` element that validates against the [OAI-PMH oai_dc schema](http://www.openarchives.org/OAI/2.0/oai_dc.xsd). A list is a `records` element with `total`, `page`, `pageSize`, `pages`, `next` and `prev` attributes, holding one `oai_dc:dc` per object.

`format` other than `json` or `xml` answers 400.

```json
{
  "@context": { "@vocab": "http://purl.org/dc/elements/1.1/" },
  "@id": "https://collection.example.org/api/v1/objects/OBJ-000123",
  "title": ["Teapot"],
  "creator": ["Example Pottery"],
  "type": ["PhysicalObject", "Teapot"],
  "identifier": ["https://collection.example.org/api/v1/objects/OBJ-000123", "OBJ-000123", "2026.1.1"]
}
```

## Mapping

Values appear in the order listed. Repeats within an element are dropped.

| Element | From |
| --- | --- |
| title | Title |
| creator | Maker |
| subject | Tags (subject tags) |
| description | Description, then the inscription as "Inscription: ..." |
| publisher | Organisation name (Settings, Branding) |
| contributor | Not used |
| date | Date made, as written (for example "about 1920") |
| type | `PhysicalObject` from the DCMI Type Vocabulary, then the object type |
| format | Materials, measurements in the collection's units, measurements note |
| identifier | Public website page (only while the website is published), API address, object number, accession number |
| source | Not used |
| language | Not used |
| relation | Collection name, API address of the whole the object is part of, API addresses of its parts, IIIF manifest (when it has public images) |
| coverage | Not used |
| rights | Object text licence label and address (Settings, Licensing), credit line |

User fields are not mapped, even when **Show in the open API** is ticked, because each collection uses them differently. They remain in the API's own JSON under `customFields`. Image rights stay with each image in the object JSON and the IIIF manifest.

## Harvesting

There is no OAI-PMH endpoint. To collect changes, page through `/api/v1/dublin-core?sort=updated&updatedSince=...`. Limits and keys are the same as for the rest of the API.
