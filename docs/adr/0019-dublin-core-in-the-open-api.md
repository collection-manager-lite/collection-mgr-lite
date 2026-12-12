# 19. Dublin Core in the open API

- **Status:** Accepted
- **Date:** 2026-12-12
- **Decided by:** the Team

## Context

The open API ([ADR 11](0011-read-only-open-api-with-iiif-off-by-default.md)) serves Public objects as our own JSON and as IIIF manifests. Library catalogues, archives, institutional repositories and many cultural heritage tools expect Dublin Core instead, and the Team asked for Dublin Core support in the API (12 December 2026). Aggregator exports such as Trove feeds stay out of scope, so the question is how to offer Dublin Core inside the existing read only API without a new kind of service.

## Decision

- Offer Simple Dublin Core: the 15 elements of the DCMI Element Set 1.1, each a list of strings, empty elements left out, in the standard order. Qualified Dublin Core (DCMI Terms such as `isPartOf`) is not used, because Simple Dublin Core is what oai_dc and most tools read.
- Two routes under the same gate, limits and keys as the rest of the API: `/api/v1/dublin-core/{number}` for one object and `/api/v1/dublin-core` for a list that reuses the objects list query (search, filters, `updatedSince`, sort and paging) through a shared `findObjects` in `api.ts`.
- Two serialisations of the same record. JSON-LD by default, with `@context` `{"@vocab": "http://purl.org/dc/elements/1.1/"}` so the plain keys are Dublin Core terms and `@id` is the object's API address. oai_dc XML (the OAI-PMH container schema) with `format=xml`, or with an Accept header that asks for XML and not JSON. A list in XML is a plain `records` element with the paging facts as attributes, holding one `oai_dc:dc` per object.
- The mapping lives in one pure module, `src/lib/server/dublin-core.ts`, fed a plain `DcSource` built from the public views only, so it cannot see Private or Restricted values. It is listed in `docs/dublin-core.md`, the Open API help topic and the product site's Technical specifications page.
- User fields are not mapped. Each collection uses them for different things, so a fixed element could mislabel them; they stay in the API's own JSON.
- No OAI-PMH endpoint for now. OAI-PMH is a harvesting protocol (verbs, resumption tokens, deleted record tracking) aimed at aggregators, which are out of scope. The list route with `sort=updated` and `updatedSince` covers incremental harvesting.

## Consequences

- No schema change, no new setting and no new switch: Dublin Core is on exactly when the open API is on.
- The mapping is a fixed rule. If collections ask to send a user field to a Dublin Core element, an Admin chosen mapping per field would be the next step.
- An OAI-PMH data provider could later wrap the same records (oai_dc is already the record format) without changing the mapping.
- The API version moves to 1.1.0 (new routes and a new `dublinCore` link on each object; nothing removed).
