# Stage pages mockup

The first level page behind each dashboard card. Original design: [Collection Manager Lite dashboard](https://claude.ai/artifact/KwCPK8wJ6W18cX4FQHBBMv), "Stage pages" page (3 December 2026).

All names, objects and counts are invented sample data, matching the counts on the dashboard mockup.

## Files

| File | Dashboard card | What it shows |
| --- | --- | --- |
| `stage-1-object-entry` | Object entry | Intake queue with Received and Under review tabs, a warning for entries waiting over 30 days, Record a new entry and Import CSV |
| `stage-2-accessioning` | Acquisition and accessioning | Summary counts, objects approved and waiting for a number, proposed accession numbers in Year.Acquisition.Item format, bulk Accession |
| `stage-3-cataloguing` | Cataloguing | Searchable Objects list with filters, Needs attention chips, bulk actions (visibility, move, collection group), Restricted and assembly examples |
| `stage-4-locations` | Locations and movement | Location tree with object counts and the Intake shelf flagged, contents of the selected location, recent moves |
| `stage-5-media-publishing` | Media and publishing | Website and API status, Publish site button, media grid, Needs attention chips (no image, no rights statement, missing alt text) |
| `stage-6-object-exit` | Object exit | Summary counts, exits in progress and completed, reasons (return, disposal, transfer, loan out) |

Each page comes as a `.png` (1440 px wide, light mode) and a static `.html` you can open in any browser. Buttons and links do nothing.

`source/` holds the original design files (`*.dc.html` and `canvas.json`). The pages reuse the shared `Header.dc.html` and `Sidebar.dc.html`. They need the design tool's runtime to render, so use the static HTML or PNGs to view them.

## Guesses to confirm

- Every page follows one pattern: breadcrumb, title with "?" help, one primary action, filters, then a list that opens the object record.
- Stage pages 2 and 6 start with a row of summary counts; the others go straight to the list.
- Images are grey placeholders.
- Light mode only. On a phone, tables become tappable card rows, as the design plan describes.
