/**
 * CSV export of the collection or any filtered Objects list, so nobody is
 * locked in. Columns match the CSV import template (so a file can go back
 * in), plus object number, status and location name. Valuations are left
 * out; contact details of sources are never included.
 */
import { mmToDisplay, gToDisplay, type Units } from "#lib/units.ts";
import { inArray } from "drizzle-orm";
import { db, schema } from "./db";
import { currentFields } from "./import";
import { orderedIds, type ObjectFilters } from "./objects";
import { getSetting } from "./settings";

const o = schema.object;

/**
 * Every matching object, in catalogue order (accession number, then object
 * number), with no row limit. Rows come in chunks of 1,000 so a large
 * collection can be streamed without holding the whole file in memory.
 */
export async function exportObjects(filters: ObjectFilters): Promise<{
  header: string[];
  count: number;
  chunks: () => AsyncGenerator<unknown[][]>;
}> {
  const units = (await getSetting("regional")).units as Units;
  // Image file names belong to an import zip, not to the record, so they are not exported.
  const fields = (await currentFields()).filter((f) => f.key !== "images");
  const ids = await orderedIds(filters);
  const [lookups, locations, groups, parties] = await Promise.all([
    db()
      .select({ id: schema.lookup.id, label: schema.lookup.label })
      .from(schema.lookup),
    db()
      .select({
        id: schema.location.id,
        code: schema.location.code,
        name: schema.location.name,
      })
      .from(schema.location),
    db()
      .select({
        id: schema.collectionGroup.id,
        name: schema.collectionGroup.name,
      })
      .from(schema.collectionGroup),
    db()
      .select({ id: schema.party.id, name: schema.party.name })
      .from(schema.party),
  ]);
  const L = new Map(lookups.map((x) => [x.id, x.label]));
  const loc = new Map(locations.map((x) => [x.id, x]));
  const G = new Map(groups.map((x) => [x.id, x.name]));
  const P = new Map(parties.map((x) => [x.id, x.name]));
  const label = (id: number | null) => (id ? (L.get(id) ?? "") : "");
  const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);

  const header = [
    "object_number",
    "status",
    "location_name",
    ...fields.map((f) => f.header),
  ];
  async function* chunks(): AsyncGenerator<unknown[][]> {
    for (let i = 0; i < ids.length; i += 1000) {
      const slice = ids.slice(i, i + 1000);
      const place = new Map(slice.map((id, n) => [id, n]));
      // Keep the global order: each chunk is put back in the order of the id list.
      const chunk = (
        await db().select().from(o).where(inArray(o.id, slice))
      ).sort((a, b) => place.get(a.id)! - place.get(b.id)!);
      const rows: unknown[][] = [];
      for (const r of chunk) {
        const value: Record<string, unknown> = {
          title: r.title,
          location_code: loc.get(r.currentLocationId)?.code ?? "",
          accession_number: r.accessionNumber,
          description: r.description,
          object_type: label(r.objectTypeId),
          materials: r.materialIds.map((m) => L.get(m) ?? "").filter(Boolean),
          subject_tags: r.subjectTags,
          maker: r.maker,
          date_made: r.dateMade,
          date_made_from: r.dateMadeFrom,
          date_made_to: r.dateMadeTo,
          height: mmToDisplay(r.heightMm, units),
          width: mmToDisplay(r.widthMm, units),
          depth: mmToDisplay(r.depthMm, units),
          weight: gToDisplay(r.weightG, units),
          dimensions_note: r.dimensionsNote,
          credit_line: r.creditLine,
          inscription: r.inscription,
          condition: label(r.conditionId),
          condition_note: r.conditionNote,
          condition_date: r.conditionDate,
          collection: r.collectionGroupId ? G.get(r.collectionGroupId) : "",
          visibility: cap(r.visibility),
          restricted_reason: label(r.restrictedReasonId),
          source: r.acquisitionPartyId
            ? P.get(r.acquisitionPartyId)
            : r.entryPartyId
              ? P.get(r.entryPartyId)
              : "",
          acquisition_method: label(r.acquisitionMethodId),
          acquisition_date: r.acquisitionDate,
          entry_date: r.entryDate,
          entry_reason: label(r.entryReasonId),
          notes: r.notes,
          custom_text_1: r.customText1,
          custom_text_2: r.customText2,
          custom_text_3: r.customText3,
          custom_date_1: r.customDate1,
          custom_date_2: r.customDate2,
        };
        rows.push([
          r.objectNumber,
          r.status,
          loc.get(r.currentLocationId)?.name ?? "",
          ...fields.map((f) => value[f.key] ?? ""),
        ]);
      }
      yield rows;
    }
  }
  return { header, count: ids.length, chunks };
}
