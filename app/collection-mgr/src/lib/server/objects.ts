/**
 * Objects: entry, review, accessioning, cataloguing, moves and Admin
 * corrections. Every change writes the audit log; status changes also write a
 * procedure event. Nothing is ever deleted: Deleted is a status.
 */
import {
  accessionSortKey,
  formatAccession,
  formatSequenceNumber,
  nextAcquisitionNumber,
  partLetter,
  validAccessionNumber,
} from "#lib/numbering.ts";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
  type AnyColumn,
  type SQL,
} from "drizzle-orm";
import { countIf } from "./counts";
import { likePattern, type DateRange, type SortDir } from "../table";
import { alias } from "drizzle-orm/pg-core";
import { audit, diff } from "./audit";
import { db, schema } from "./db";
import { getSetting } from "./settings";
import {
  currentLoanDirectionSql,
  currentLoanNumberSql,
  notBorrowedSql,
} from "./loan-sql";

const o = schema.object;

export class ObjectRuleError extends Error {}

export type ObjectStatus = (typeof schema.objectStatusEnum.enumValues)[number];
export type Visibility = (typeof schema.visibilityEnum.enumValues)[number];
type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

export const STATUS_LABELS: Record<ObjectStatus, string> = {
  received: "Received",
  under_review: "Under review",
  accessioned: "Accessioned",
  exited: "Exited",
  deleted: "Deleted",
};

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------

async function nextObjectNumber(tx: Tx): Promise<string> {
  const { objectPrefix, objectDigits } = await getSetting("numbering");
  // A prefix change never renames old objects, so skip any number already taken.
  for (;;) {
    const [{ n }] = (await tx.execute(
      sql`SELECT nextval('object_number_seq')::int AS n`,
    )) as unknown as { n: number }[];
    const num = formatSequenceNumber(objectPrefix, objectDigits, n);
    const taken = await tx
      .select({ id: o.id })
      .from(o)
      .where(eq(o.objectNumber, num));
    if (!taken.length) return num;
  }
}

async function nextReceiptNumber(tx: Tx): Promise<string> {
  const { receiptPrefix, receiptDigits } = await getSetting("numbering");
  const [{ n }] = (await tx.execute(
    sql`SELECT nextval('receipt_number_seq')::int AS n`,
  )) as unknown as { n: number }[];
  return formatSequenceNumber(receiptPrefix, receiptDigits, n);
}

export async function allAccessionNumbers(): Promise<string[]> {
  const rows = await db()
    .select({ a: o.accessionNumber })
    .from(o)
    .where(isNotNull(o.accessionNumber));
  return rows.map((r) => r.a!);
}

// ---------------------------------------------------------------------------
// Parties
// ---------------------------------------------------------------------------

export interface PartyInput {
  id?: number | null;
  name: string;
  kind?: "person" | "organisation" | "unknown";
  email?: string | null;
  phone?: string | null;
}

/** Use an existing party (by id, or exact name) or create a new one. */
export async function findOrCreateParty(
  input: PartyInput,
  userId: string,
  tx: Tx | ReturnType<typeof db> = db(),
): Promise<number | null> {
  if (input.id) return input.id;
  const name = input.name.trim();
  if (!name) return null;
  const found = await tx
    .select({ id: schema.party.id })
    .from(schema.party)
    .where(
      and(
        sql`lower(${schema.party.name}) = ${name.toLowerCase()}`,
        eq(schema.party.active, true),
      ),
    )
    .limit(1);
  if (found.length) {
    // Fill in contact details we did not have before; never overwrite.
    if (input.email || input.phone) {
      await tx
        .update(schema.party)
        .set({
          email: sql`coalesce(${schema.party.email}, ${input.email || null})`,
          phone: sql`coalesce(${schema.party.phone}, ${input.phone || null})`,
        })
        .where(eq(schema.party.id, found[0].id));
    }
    return found[0].id;
  }
  const [row] = await tx
    .insert(schema.party)
    .values({
      name,
      kind: input.kind ?? "person",
      email: input.email?.trim() || null,
      phone: input.phone?.trim() || null,
      createdBy: userId,
      updatedBy: userId,
    })
    .returning({ id: schema.party.id });
  await audit({
    userId,
    table: "party",
    recordId: row.id,
    action: "create",
    changes: diff(null, { name }),
  });
  return row.id;
}

export async function partyNames(): Promise<{ id: number; name: string }[]> {
  return db()
    .select({ id: schema.party.id, name: schema.party.name })
    .from(schema.party)
    .where(eq(schema.party.active, true))
    .orderBy(asc(schema.party.name))
    .limit(2000);
}

// ---------------------------------------------------------------------------
// Object entry
// ---------------------------------------------------------------------------

export interface EntryInput {
  party: PartyInput;
  entryDate: string;
  entryReasonId: number | null;
  entryNote: string | null;
  locationId: number | null;
  objects: {
    title: string;
    description: string | null;
    objectTypeId: number | null;
  }[];
}

/** Record one arrival: one receipt number, one or more objects, each with its own permanent object number. */
export async function recordEntry(input: EntryInput, userId: string) {
  const items = input.objects.filter((x) => x.title.trim());
  if (!items.length)
    throw new ObjectRuleError("Give at least one object a title.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.entryDate))
    throw new ObjectRuleError("Enter the date it arrived.");
  const records = await getSetting("records");
  const locationId = input.locationId ?? records.intakeLocationId;
  if (!locationId)
    throw new ObjectRuleError("Choose where the objects are now.");
  await assertActiveLocation(locationId);

  const created = await db().transaction(async (tx) => {
    const partyId = await findOrCreateParty(input.party, userId, tx);
    const receipt = await nextReceiptNumber(tx);
    const out: { id: number; objectNumber: string; title: string }[] = [];
    for (const item of items) {
      const objectNumber = await nextObjectNumber(tx);
      const [row] = await tx
        .insert(o)
        .values({
          objectNumber,
          title: item.title.trim(),
          description: item.description?.trim() || null,
          objectTypeId: item.objectTypeId,
          status: "received",
          currentLocationId: locationId,
          visibility:
            records.defaultVisibility === "restricted"
              ? "private"
              : records.defaultVisibility,
          receiptNumber: receipt,
          entryDate: input.entryDate,
          entryReasonId: input.entryReasonId,
          entryPartyId: partyId,
          entryNote: input.entryNote?.trim() || null,
          createdBy: userId,
          updatedBy: userId,
        })
        .returning({ id: o.id, objectNumber: o.objectNumber, title: o.title });
      await tx
        .insert(schema.movement)
        .values({
          objectId: row.id,
          fromLocationId: null,
          toLocationId: locationId,
          movedBy: userId,
          reason: "Received",
        });
      await tx.insert(schema.procedureEvent).values({
        objectId: row.id,
        type: "entry",
        eventDate: input.entryDate,
        userId,
        notes: input.entryNote?.trim() || null,
        details: { receiptNumber: receipt },
      });
      out.push(row);
    }
    return { receipt, objects: out };
  });
  for (const c of created.objects) {
    await audit({
      userId,
      table: "object",
      recordId: c.id,
      action: "create",
      changes: diff(null, {
        objectNumber: c.objectNumber,
        title: c.title,
        status: "received",
      }),
    });
  }
  return created;
}

async function assertActiveLocation(id: number) {
  const [loc] = await db()
    .select({ active: schema.location.active })
    .from(schema.location)
    .where(eq(schema.location.id, id));
  if (!loc?.active) throw new ObjectRuleError("Choose an active location.");
}

async function loadStatuses(ids: number[]) {
  if (!ids.length) throw new ObjectRuleError("Select at least one object.");
  return db()
    .select({
      id: o.id,
      status: o.status,
      objectNumber: o.objectNumber,
      decision: o.decision,
      parentId: o.parentId,
    })
    .from(o)
    .where(inArray(o.id, ids));
}

/** Ids among these that are borrowed (on a loan in). */
async function borrowedIds(ids: number[]): Promise<Set<number>> {
  if (!ids.length) return new Set();
  const rows = await db()
    .select({ id: o.id })
    .from(o)
    .where(and(inArray(o.id, ids), sql`NOT ${notBorrowedSql(o.id)}`));
  return new Set(rows.map((r) => r.id));
}

/** Received > Under review. */
export async function startReview(ids: number[], userId: string) {
  const rows = await loadStatuses(ids);
  const borrowed = await borrowedIds(rows.map((r) => r.id));
  const ok = rows.filter((r) => r.status === "received" && !borrowed.has(r.id));
  for (const r of ok) {
    await db()
      .update(o)
      .set({ status: "under_review", updatedBy: userId })
      .where(eq(o.id, r.id));
    await db()
      .insert(schema.procedureEvent)
      .values({ objectId: r.id, type: "review", userId });
    await audit({
      userId,
      table: "object",
      recordId: r.id,
      action: "status",
      changes: { status: { before: "received", after: "under_review" } },
    });
  }
  return ok.length;
}

/** Approve (goes to Accessioning) or decline (waits to be returned through Object exit). */
export async function decide(
  ids: number[],
  decision: "approved" | "declined",
  note: string | null,
  userId: string,
) {
  const rows = await loadStatuses(ids);
  const borrowed = await borrowedIds(rows.map((r) => r.id));
  const ok = rows.filter(
    (r) =>
      (r.status === "received" || r.status === "under_review") &&
      !borrowed.has(r.id),
  );
  if (!ok.length && borrowed.size)
    throw new ObjectRuleError(
      "Borrowed objects belong to the lender, so they cannot be approved or declined.",
    );
  if (!ok.length)
    throw new ObjectRuleError(
      "Only objects in Object entry can be approved or declined.",
    );
  for (const r of ok) {
    await db()
      .update(o)
      .set({
        status: "under_review",
        decision,
        decisionAt: new Date(),
        decisionBy: userId,
        decisionNote: note?.trim() || null,
        updatedBy: userId,
      })
      .where(eq(o.id, r.id));
    await db()
      .insert(schema.procedureEvent)
      .values({
        objectId: r.id,
        type: decision === "approved" ? "approve" : "decline",
        userId,
        notes: note?.trim() || null,
      });
    await audit({
      userId,
      table: "object",
      recordId: r.id,
      action: decision === "approved" ? "approve" : "decline",
      changes: { decision: { before: r.decision, after: decision } },
      note,
    });
  }
  return ok.length;
}

/** Take back an approval or decline, so the object waits for a decision again. */
export async function clearDecision(id: number, userId: string) {
  const [r] = await loadStatuses([id]);
  if (!r || r.status === "accessioned" || !r.decision)
    throw new ObjectRuleError("There is no decision to undo.");
  await db()
    .update(o)
    .set({
      decision: null,
      decisionAt: null,
      decisionBy: null,
      updatedBy: userId,
    })
    .where(eq(o.id, id));
  await db()
    .insert(schema.procedureEvent)
    .values({ objectId: id, type: "review", userId, notes: "Decision undone" });
  await audit({
    userId,
    table: "object",
    recordId: id,
    action: "undo-decision",
    changes: { decision: { before: r.decision, after: null } },
  });
}

// ---------------------------------------------------------------------------
// Accessioning
// ---------------------------------------------------------------------------

export interface ProposalRow {
  id: number;
  objectNumber: string;
  title: string;
  accessionNumber: string;
  parts: { id: number; objectNumber: string; accessionNumber: string }[];
}

/**
 * Suggest accession numbers. Separately: each object gets its own new
 * acquisition number (2026.19.1, 2026.20.1). Together: they share one
 * acquisition (2026.19.1, 2026.19.2). Parts of an assembly add letters.
 */
export async function proposeAccessionNumbers(
  ids: number[],
  together: boolean,
  year: number,
): Promise<ProposalRow[]> {
  if (!ids.length) return [];
  const used = new Set(await allAccessionNumbers());
  const rows = await db()
    .select({ id: o.id, objectNumber: o.objectNumber, title: o.title })
    .from(o)
    .where(
      and(
        inArray(o.id, ids),
        isNull(o.accessionNumber),
        ne(o.status, "deleted"),
      ),
    )
    .orderBy(asc(o.objectNumber));
  const children = await db()
    .select({ id: o.id, parentId: o.parentId, objectNumber: o.objectNumber })
    .from(o)
    .where(
      and(
        inArray(o.parentId, rows.map((r) => r.id).concat(-1)),
        isNull(o.accessionNumber),
        inArray(o.status, ["received", "under_review"]),
      ),
    )
    .orderBy(asc(o.objectNumber));
  const top = rows.filter((r) => !children.some((c) => c.id === r.id));
  let acq = nextAcquisitionNumber(used, year);
  let item = 1;
  return top.map((r) => {
    const base = formatAccession(year, acq, item);
    if (together) item++;
    else acq++;
    const parts = children
      .filter((c) => c.parentId === r.id)
      .map((c, i) => ({
        id: c.id,
        objectNumber: c.objectNumber,
        accessionNumber: `${base}${partLetter(i)}`,
      }));
    return { ...r, accessionNumber: base, parts };
  });
}

export interface AccessionInput {
  /** object id > accession number (parts included). */
  numbers: Record<number, string>;
  acquisitionMethodId: number | null;
  acquisitionParty: PartyInput | null;
  acquisitionDate: string | null;
  acquisitionNote: string | null;
  titleTransferred: boolean;
  /** Create a collection group for these objects. */
  groupName: string | null;
  groupId: number | null;
}

export async function accession(input: AccessionInput, userId: string) {
  const ids = Object.keys(input.numbers).map(Number);
  if (!ids.length) throw new ObjectRuleError("Select at least one object.");
  const seen = new Set<string>();
  for (const [id, num] of Object.entries(input.numbers)) {
    const problem = validAccessionNumber(num);
    if (problem) throw new ObjectRuleError(problem);
    const key = num.trim().toLowerCase();
    if (seen.has(key))
      throw new ObjectRuleError(`${num} is given to more than one object.`);
    seen.add(key);
    input.numbers[Number(id)] = num.trim();
  }
  const clash = await db()
    .select({ a: o.accessionNumber, n: o.objectNumber })
    .from(o)
    .where(inArray(sql`lower(${o.accessionNumber})`, [...seen]));
  if (clash.length)
    throw new ObjectRuleError(
      `${clash[0].a} is already used by ${clash[0].n}. Choose another number.`,
    );
  const rows = await loadStatuses(ids);
  const bad = rows.find(
    (r) => r.status !== "received" && r.status !== "under_review",
  );
  if (bad)
    throw new ObjectRuleError(
      `${bad.objectNumber} is not waiting in Object entry, so it cannot be accessioned.`,
    );
  if (rows.length !== ids.length)
    throw new ObjectRuleError("One of the objects was not found.");

  const done = await db().transaction(async (tx) => {
    const partyId = input.acquisitionParty
      ? await findOrCreateParty(input.acquisitionParty, userId, tx)
      : null;
    let groupId = input.groupId;
    if (!groupId && input.groupName?.trim()) {
      const [g] = await tx
        .insert(schema.collectionGroup)
        .values({
          name: input.groupName.trim(),
          sourcePartyId: partyId,
          createdBy: userId,
          updatedBy: userId,
        })
        .returning({ id: schema.collectionGroup.id });
      groupId = g.id;
    }
    const now = new Date();
    for (const r of rows) {
      const num = input.numbers[r.id];
      await tx
        .update(o)
        .set({
          status: "accessioned",
          accessionNumber: num,
          accessionSortKey: accessionSortKey(num),
          decision: "approved",
          decisionAt: sql`coalesce(${o.decisionAt}, now())`,
          decisionBy: sql`coalesce(${o.decisionBy}, ${userId})`,
          acquisitionMethodId: input.acquisitionMethodId,
          acquisitionPartyId: partyId ?? sql`${o.entryPartyId}`,
          acquisitionDate: input.acquisitionDate || null,
          acquisitionNote: input.acquisitionNote?.trim() || null,
          titleTransferred: input.titleTransferred,
          accessionedAt: now,
          accessionedBy: userId,
          ...(groupId ? { collectionGroupId: groupId } : {}),
          updatedBy: userId,
        })
        .where(eq(o.id, r.id));
      await tx.insert(schema.procedureEvent).values({
        objectId: r.id,
        type: "accession",
        eventDate: input.acquisitionDate || null,
        userId,
        notes: input.acquisitionNote?.trim() || null,
        details: {
          accessionNumber: num,
          titleTransferred: input.titleTransferred,
        },
      });
    }
    return { groupId };
  });
  for (const r of rows) {
    await audit({
      userId,
      table: "object",
      recordId: r.id,
      action: "accession",
      changes: {
        status: { before: r.status, after: "accessioned" },
        accessionNumber: { before: null, after: input.numbers[r.id] },
      },
    });
  }
  return { count: rows.length, groupId: done.groupId };
}

/** Admin correction of an accession number. Logged. */
export async function changeAccessionNumber(
  id: number,
  value: string,
  reason: string,
  userId: string,
) {
  const problem = validAccessionNumber(value);
  if (problem) throw new ObjectRuleError(problem);
  if (!reason.trim())
    throw new ObjectRuleError("Say why the number is changing.");
  const num = value.trim();
  const [cur] = await db()
    .select({ a: o.accessionNumber, status: o.status })
    .from(o)
    .where(eq(o.id, id));
  if (!cur?.a)
    throw new ObjectRuleError("This object has no accession number to change.");
  if (cur.a === num) return;
  const clash = await db()
    .select({ n: o.objectNumber })
    .from(o)
    .where(
      and(
        sql`lower(${o.accessionNumber}) = ${num.toLowerCase()}`,
        ne(o.id, id),
      ),
    );
  if (clash.length)
    throw new ObjectRuleError(`${num} is already used by ${clash[0].n}.`);
  await db()
    .update(o)
    .set({
      accessionNumber: num,
      accessionSortKey: accessionSortKey(num),
      updatedBy: userId,
    })
    .where(eq(o.id, id));
  await db()
    .insert(schema.procedureEvent)
    .values({
      objectId: id,
      type: "accession_number_change",
      userId,
      notes: reason.trim(),
      details: { before: cur.a, after: num },
    });
  await audit({
    userId,
    table: "object",
    recordId: id,
    action: "accession-number",
    changes: { accessionNumber: { before: cur.a, after: num } },
    note: reason.trim(),
  });
}

// ---------------------------------------------------------------------------
// Delete and restore (Admin)
// ---------------------------------------------------------------------------

export async function deleteObject(id: number, reason: string, userId: string) {
  const [r] = await loadStatuses([id]);
  if (!r) throw new ObjectRuleError("Object not found.");
  if (r.status !== "received" && r.status !== "under_review")
    throw new ObjectRuleError(
      "Only objects that were never accessioned can be deleted. Accessioned objects leave through Object exit.",
    );
  if (!reason.trim())
    throw new ObjectRuleError(
      'Say why it is being deleted, for example "entered twice".',
    );
  await db()
    .update(o)
    .set({ status: "deleted", statusBeforeDelete: r.status, updatedBy: userId })
    .where(eq(o.id, id));
  await db()
    .insert(schema.procedureEvent)
    .values({ objectId: id, type: "delete", userId, notes: reason.trim() });
  await audit({
    userId,
    table: "object",
    recordId: id,
    action: "delete",
    changes: { status: { before: r.status, after: "deleted" } },
    note: reason.trim(),
  });
}

export async function restoreObject(id: number, userId: string) {
  const [r] = await db()
    .select({
      status: o.status,
      before: o.statusBeforeDelete,
      accessionNumber: o.accessionNumber,
    })
    .from(o)
    .where(eq(o.id, id));
  if (r?.status !== "deleted")
    throw new ObjectRuleError("This object is not deleted.");
  const back = r.before ?? "received";
  if (back === "accessioned" && !r.accessionNumber)
    throw new ObjectRuleError(
      "This object came from a CSV import that was undone, so it has no accession number. Import the corrected file again instead.",
    );
  await db()
    .update(o)
    .set({ status: back, statusBeforeDelete: null, updatedBy: userId })
    .where(eq(o.id, id));
  await db()
    .insert(schema.procedureEvent)
    .values({ objectId: id, type: "restore", userId });
  await audit({
    userId,
    table: "object",
    recordId: id,
    action: "restore",
    changes: { status: { before: "deleted", after: back } },
  });
}

// ---------------------------------------------------------------------------
// Cataloguing
// ---------------------------------------------------------------------------

/** Fields a User may edit on the record page. Numbers, status and location have their own actions. */
export const EDITABLE_FIELDS = [
  "title",
  "description",
  "objectTypeId",
  "materialIds",
  "subjectTags",
  "maker",
  "dateMade",
  "dateMadeFrom",
  "dateMadeTo",
  "heightMm",
  "widthMm",
  "depthMm",
  "weightG",
  "dimensionsNote",
  "creditLine",
  "conditionId",
  "conditionNote",
  "conditionDate",
  "inscription",
  "notes",
  "parentId",
  "collectionGroupId",
  "visibility",
  "restrictedReasonId",
  "restrictedNote",
  "customText1",
  "customText2",
  "customText3",
  "customDate1",
  "customDate2",
  "entryReasonId",
  "entryNote",
  "acquisitionMethodId",
  "acquisitionDate",
  "acquisitionNote",
  "titleTransferred",
] as const;
export type EditableField = (typeof EDITABLE_FIELDS)[number];
export type ObjectPatch = Partial<Record<EditableField, unknown>>;

export async function updateObject(
  id: number,
  patch: ObjectPatch,
  userId: string,
) {
  const [cur] = await db().select().from(o).where(eq(o.id, id));
  if (!cur) throw new ObjectRuleError("Object not found.");
  if (cur.status === "deleted" || cur.status === "exited")
    throw new ObjectRuleError("This record is read only.");
  const next: Record<string, unknown> = {};
  for (const k of EDITABLE_FIELDS) if (k in patch) next[k] = patch[k];
  if ("title" in next && !String(next.title ?? "").trim())
    throw new ObjectRuleError("Give the object a title.");
  const vis = (next.visibility ?? cur.visibility) as Visibility;
  const reason =
    "restrictedReasonId" in next
      ? next.restrictedReasonId
      : cur.restrictedReasonId;
  if (vis === "restricted" && !reason)
    throw new ObjectRuleError("Choose a reason for Restricted.");
  if (vis !== "restricted" && "visibility" in next)
    next.restrictedReasonId = null;
  if (next.parentId !== undefined && next.parentId !== null)
    await assertValidParent(id, next.parentId as number);
  const from = next.dateMadeFrom as number | null | undefined;
  const to = next.dateMadeTo as number | null | undefined;
  if (from && to && from > to)
    throw new ObjectRuleError(
      '"Made from" must be the same year as or before "made to".',
    );

  const before = Object.fromEntries(
    Object.keys(next).map((k) => [k, (cur as Record<string, unknown>)[k]]),
  );
  const changes = diff(before, next);
  if (!Object.keys(changes).length) return false;
  await db()
    .update(o)
    .set({ ...next, updatedBy: userId })
    .where(eq(o.id, id));
  await audit({
    userId,
    table: "object",
    recordId: id,
    action: "update",
    changes,
  });
  return true;
}

async function assertValidParent(id: number, parentId: number) {
  if (parentId === id)
    throw new ObjectRuleError("An object cannot be part of itself.");
  let cur: number | null = parentId;
  const seen = new Set<number>();
  while (cur !== null) {
    if (cur === id || seen.has(cur))
      throw new ObjectRuleError(
        "That would make the object part of one of its own parts.",
      );
    seen.add(cur);
    const [r] = await db()
      .select({ p: o.parentId, s: o.status })
      .from(o)
      .where(eq(o.id, cur));
    if (!r) throw new ObjectRuleError("That parent object was not found.");
    if (cur === parentId && r.s === "deleted")
      throw new ObjectRuleError("That parent object is deleted.");
    cur = r.p;
  }
}

/** Bulk visibility change. */
export async function setVisibility(
  ids: number[],
  visibility: Visibility,
  restrictedReasonId: number | null,
  userId: string,
) {
  if (visibility === "restricted" && !restrictedReasonId)
    throw new ObjectRuleError("Choose a reason for Restricted.");
  let n = 0;
  for (const id of ids) {
    try {
      if (
        await updateObject(
          id,
          {
            visibility,
            restrictedReasonId:
              visibility === "restricted" ? restrictedReasonId : null,
          },
          userId,
        )
      )
        n++;
    } catch (e) {
      if (!(e instanceof ObjectRuleError)) throw e;
    }
  }
  return n;
}

/** The given objects plus all their parts (and parts of parts), skipping deleted ones. */
export async function withParts(ids: number[]) {
  let all = [...new Set(ids)];
  let frontier = all;
  while (frontier.length) {
    const kids = await db()
      .select({ id: o.id })
      .from(o)
      .where(and(inArray(o.parentId, frontier), ne(o.status, "deleted")));
    frontier = kids.map((k) => k.id).filter((k) => !all.includes(k));
    all = all.concat(frontier);
  }
  return all;
}

/**
 * Put objects in a collection group, or take them out (null). Parts always go with their
 * whole, so an assembly is never split across groups. Returns how many records changed.
 */
export async function setCollectionGroup(
  ids: number[],
  groupId: number | null,
  userId: string,
) {
  let n = 0;
  for (const id of await withParts(ids)) {
    try {
      if (await updateObject(id, { collectionGroupId: groupId }, userId)) n++;
    } catch (e) {
      if (!(e instanceof ObjectRuleError)) throw e;
    }
  }
  return n;
}

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------

/** Move objects (and, by default, their parts) to a location. Every move writes a history row. */
export async function moveObjects(
  ids: number[],
  toLocationId: number,
  reason: string | null,
  includeParts: boolean,
  userId: string,
) {
  if (!ids.length) throw new ObjectRuleError("Select at least one object.");
  await assertActiveLocation(toLocationId);
  const { onLoanLocationId } = await getSetting("loans");
  if (onLoanLocationId && toLocationId === onLoanLocationId)
    throw new ObjectRuleError(
      "Only loans move objects to the On loan location. Open the loan and press Mark as out.",
    );
  let all = [...new Set(ids)];
  if (includeParts) {
    let frontier = all;
    while (frontier.length) {
      const kids = await db()
        .select({ id: o.id })
        .from(o)
        .where(
          and(
            inArray(o.parentId, frontier),
            inArray(o.status, ["received", "under_review", "accessioned"]),
          ),
        );
      frontier = kids.map((k) => k.id).filter((k) => !all.includes(k));
      all = all.concat(frontier);
    }
  }
  const rows = await db()
    .select({ id: o.id, from: o.currentLocationId, status: o.status })
    .from(o)
    .where(inArray(o.id, all));
  // Objects out on loan are not here, so they come back only when their loan is returned.
  const away = rows.filter(
    (r) =>
      onLoanLocationId &&
      r.from === onLoanLocationId &&
      r.status !== "deleted" &&
      r.status !== "exited",
  );
  const movable = rows.filter(
    (r) =>
      r.status !== "deleted" &&
      r.status !== "exited" &&
      r.from !== toLocationId &&
      !away.includes(r),
  );
  if (!movable.length && away.length)
    throw new ObjectRuleError(
      `${away.length === 1 ? "This object is" : "These objects are"} out on loan. Mark the loan as returned to bring ${away.length === 1 ? "it" : "them"} back.`,
    );
  if (!movable.length) return 0;
  await db().transaction(async (tx) => {
    for (const r of movable) {
      await tx
        .update(o)
        .set({ currentLocationId: toLocationId, updatedBy: userId })
        .where(eq(o.id, r.id));
      await tx
        .insert(schema.movement)
        .values({
          objectId: r.id,
          fromLocationId: r.from,
          toLocationId,
          movedBy: userId,
          reason: reason?.trim() || null,
        });
    }
  });
  for (const r of movable) {
    await audit({
      userId,
      table: "object",
      recordId: r.id,
      action: "move",
      changes: { currentLocationId: { before: r.from, after: toLocationId } },
      note: reason,
    });
  }
  return movable.length;
}

export async function objectCountsByLocation(): Promise<
  Record<number, number>
> {
  const rows = await db()
    .select({ loc: o.currentLocationId, n: count() })
    .from(o)
    .where(inArray(o.status, ["received", "under_review", "accessioned"]))
    .groupBy(o.currentLocationId);
  return Object.fromEntries(rows.map((r) => [r.loc, r.n]));
}

const fromLoc = alias(schema.location, "from_loc");
const toLoc = alias(schema.location, "to_loc");

export async function recentMoves(opts: {
  locationId?: number;
  objectId?: number;
  limit?: number;
}) {
  const where: SQL[] = [];
  if (opts.locationId)
    where.push(
      or(
        eq(schema.movement.toLocationId, opts.locationId),
        eq(schema.movement.fromLocationId, opts.locationId),
      )!,
    );
  if (opts.objectId) where.push(eq(schema.movement.objectId, opts.objectId));
  return db()
    .select({
      id: schema.movement.id,
      at: schema.movement.movedAt,
      reason: schema.movement.reason,
      objectId: o.id,
      objectNumber: o.objectNumber,
      accessionNumber: o.accessionNumber,
      title: o.title,
      fromId: fromLoc.id,
      fromName: fromLoc.name,
      toId: toLoc.id,
      toName: toLoc.name,
      firstName: schema.user.firstName,
      lastName: schema.user.lastName,
    })
    .from(schema.movement)
    .innerJoin(o, eq(o.id, schema.movement.objectId))
    .innerJoin(toLoc, eq(toLoc.id, schema.movement.toLocationId))
    .leftJoin(fromLoc, eq(fromLoc.id, schema.movement.fromLocationId))
    .leftJoin(schema.user, eq(schema.user.id, schema.movement.movedBy))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(schema.movement.movedAt), desc(schema.movement.id))
    .limit(opts.limit ?? 20);
}

// ---------------------------------------------------------------------------
// Lists
// ---------------------------------------------------------------------------

export interface ObjectFilters {
  q?: string;
  statuses?: ObjectStatus[];
  decision?: "approved" | "declined" | "none" | null;
  objectTypeId?: number | null;
  locationIds?: number[] | null;
  visibility?: Visibility | null;
  groupId?: number | null;
  attention?: "missing-core" | "no-image" | "waiting" | null;
  waitingDays?: number;
  sort?: "oldest" | "newest" | "number" | "accession" | "title" | "updated";
  /** A column the person sorted by in a table; wins over `sort`. */
  orderBy?: { key: ObjectSortKey; dir: SortDir } | null;
  /** Column filters from table headers. */
  numberLike?: string;
  titleLike?: string;
  partyLike?: string;
  state?: ObjectStatus | null;
  record?: "complete" | "incomplete" | null;
  /** Only objects marked Missing by a stocktake. */
  missing?: boolean;
  /** Date filters from table headings. Moments are compared as days in `timeZone`. */
  receivedRange?: DateRange | null;
  decidedRange?: DateRange | null;
  accessionedRange?: DateRange | null;
  timeZone?: string;
  page?: number;
  pageSize?: number;
}

/** Columns an object table can sort by. */
export const OBJECT_SORTS = [
  "number",
  "title",
  "type",
  "location",
  "visibility",
  "status",
  "record",
  "party",
  "received",
  "decided",
  "accessioned",
  "parts",
] as const;
export type ObjectSortKey = (typeof OBJECT_SORTS)[number];
const OBJECT_STATUSES: ObjectStatus[] = [
  "received",
  "under_review",
  "accessioned",
  "exited",
  "deleted",
];
export const isObjectStatus = (v: string | null): v is ObjectStatus =>
  !!v && (OBJECT_STATUSES as string[]).includes(v);

const hasPrimaryImage = sql`EXISTS (SELECT 1 FROM ${schema.media} m WHERE m.object_id = ${o.id} AND m.is_primary AND m.active)`;
/** Matches the "Incomplete" badge on the Objects list: no description, no type or no primary image. */
const incompleteSql = sql`(${o.description} IS NULL OR ${o.description} = '' OR ${o.objectTypeId} IS NULL OR NOT ${hasPrimaryImage})`;
/** A date range test for a date column, or a timestamp column read as a day in a time zone. */
export function dateRangeSql(
  col: SQL | AnyColumn,
  r: DateRange | null | undefined,
  timeZone?: string,
): SQL | undefined {
  if (!r) return undefined;
  const day = timeZone
    ? sql`(${col} AT TIME ZONE ${timeZone})::date`
    : sql`${col}::date`;
  const parts: SQL[] = [];
  if (r.from) parts.push(sql`${day} >= ${r.from}::date`);
  if (r.to) parts.push(sql`${day} <= ${r.to}::date`);
  return and(...parts);
}
const ordered = (expr: SQL | AnyColumn, dir: SortDir) =>
  dir === "desc" ? sql`${expr} DESC NULLS LAST` : sql`${expr} ASC NULLS LAST`;

const primaryMedia = alias(schema.media, "primary_media");

function filterWhere(f: ObjectFilters): SQL | undefined {
  const where: SQL[] = [];
  if (f.statuses?.length) where.push(inArray(o.status, f.statuses));
  else where.push(ne(o.status, "deleted"));
  // Lists of objects in Object entry leave out borrowed objects: they are not offered to the collection.
  if (
    f.statuses?.length &&
    f.statuses.every((s) => s === "received" || s === "under_review")
  )
    where.push(notBorrowedSql(o.id));
  if (f.decision === "none") where.push(isNull(o.decision));
  else if (f.decision) where.push(eq(o.decision, f.decision));
  if (f.objectTypeId) where.push(eq(o.objectTypeId, f.objectTypeId));
  if (f.locationIds?.length)
    where.push(inArray(o.currentLocationId, f.locationIds));
  if (f.visibility) where.push(eq(o.visibility, f.visibility));
  if (f.groupId) where.push(eq(o.collectionGroupId, f.groupId));
  if (f.attention === "missing-core")
    where.push(
      or(isNull(o.objectTypeId), isNull(o.description), eq(o.description, ""))!,
    );
  if (f.attention === "no-image") where.push(sql`NOT ${hasPrimaryImage}`);
  if (f.numberLike?.trim())
    where.push(
      or(
        ilike(o.objectNumber, likePattern(f.numberLike)),
        ilike(o.accessionNumber, likePattern(f.numberLike)),
      )!,
    );
  if (f.titleLike?.trim()) where.push(ilike(o.title, likePattern(f.titleLike)));
  if (f.partyLike?.trim())
    where.push(
      sql`EXISTS (SELECT 1 FROM ${schema.party} p WHERE p.id = ${o.entryPartyId} AND p.name ILIKE ${likePattern(f.partyLike)})`,
    );
  if (f.state) where.push(eq(o.status, f.state));
  for (const cond of [
    dateRangeSql(o.entryDate, f.receivedRange),
    dateRangeSql(o.decisionAt, f.decidedRange, f.timeZone ?? "UTC"),
    dateRangeSql(o.accessionedAt, f.accessionedRange, f.timeZone ?? "UTC"),
  ])
    if (cond) where.push(cond);
  if (f.missing) where.push(isNotNull(o.missingAt));
  if (f.record === "incomplete") where.push(incompleteSql);
  if (f.record === "complete") where.push(sql`NOT ${incompleteSql}`);
  if (f.attention === "waiting")
    where.push(
      sql`${o.entryDate} < (current_date - ${f.waitingDays ?? 30}::int)`,
    );
  const q = f.q?.trim();
  if (q) {
    const like = likePattern(q);
    // search_text holds numbers, title, maker, receipt, tags, entry note and description,
    // trigram indexed; the source's name is matched through the party index.
    where.push(
      or(
        ilike(o.searchText, like),
        sql`${o.entryPartyId} = ANY (ARRAY(SELECT p.id FROM ${schema.party} p WHERE p.name ILIKE ${like}))`,
      )!,
    );
  }
  return and(...where);
}

export async function listObjects(f: ObjectFilters) {
  const pageSize = Math.min(Math.max(f.pageSize ?? 25, 1), 200);
  const page = Math.max(f.page ?? 1, 1);
  const where = filterWhere(f);
  const typeL = alias(schema.lookup, "type_l");
  const sortExpr: Record<ObjectSortKey, (SQL | AnyColumn)[]> = {
    number: [o.accessionSortKey, o.objectNumber],
    title: [sql`lower(${o.title})`],
    type: [sql`lower(${typeL.label})`],
    location: [
      sql`(SELECT lower(l.name) FROM ${schema.location} l WHERE l.id = ${o.currentLocationId})`,
    ],
    visibility: [o.visibility],
    status: [o.status],
    record: [incompleteSql],
    party: [sql`lower(${schema.party.name})`],
    received: [o.entryDate],
    decided: [o.decisionAt],
    accessioned: [o.accessionedAt],
    parts: [
      sql`(SELECT count(*) FROM ${schema.object} c WHERE c.parent_id = ${o.id} AND c.status <> 'deleted')`,
    ],
  };
  const custom = f.orderBy
    ? [
        ...sortExpr[f.orderBy.key].map((e) => ordered(e, f.orderBy!.dir)),
        asc(o.id),
      ]
    : null;
  const order =
    custom ??
    {
      oldest: [asc(o.entryDate), asc(o.id)],
      newest: [desc(o.createdAt), desc(o.id)],
      number: [asc(o.objectNumber)],
      accession: [asc(o.accessionSortKey), asc(o.objectNumber)],
      title: [asc(o.title), asc(o.id)],
      updated: [desc(o.updatedAt), desc(o.id)],
    }[f.sort ?? "newest"];
  const [rows, [{ total }]] = await Promise.all([
    db()
      .select({
        id: o.id,
        objectNumber: o.objectNumber,
        accessionNumber: o.accessionNumber,
        title: o.title,
        description: o.description,
        status: o.status,
        decision: o.decision,
        decisionAt: o.decisionAt,
        visibility: o.visibility,
        entryDate: o.entryDate,
        receiptNumber: o.receiptNumber,
        accessionedAt: o.accessionedAt,
        objectTypeId: o.objectTypeId,
        objectType: typeL.label,
        locationId: o.currentLocationId,
        parentId: o.parentId,
        partyName: schema.party.name,
        primaryMediaId: primaryMedia.id,
        primaryReady: sql<boolean>`${primaryMedia.derivativeStatus} = 'ready'`,
        parts: sql<number>`(SELECT count(*)::int FROM ${schema.object} c WHERE c.parent_id = ${o.id} AND c.status <> 'deleted')`,
        loanNumber: currentLoanNumberSql(o.id),
        loanDirection: currentLoanDirectionSql(o.id),
        missingAt: o.missingAt,
      })
      .from(o)
      .leftJoin(typeL, eq(typeL.id, o.objectTypeId))
      .leftJoin(schema.party, eq(schema.party.id, o.entryPartyId))
      .leftJoin(
        primaryMedia,
        and(
          eq(primaryMedia.objectId, o.id),
          eq(primaryMedia.isPrimary, true),
          eq(primaryMedia.active, true),
        ),
      )
      .where(where)
      .orderBy(...order)
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db().select({ total: count() }).from(o).where(where),
  ]);
  return {
    rows,
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function countObjects(f: ObjectFilters): Promise<number> {
  const [{ n }] = await db()
    .select({ n: count() })
    .from(o)
    .where(filterWhere(f));
  return n;
}

/**
 * Ids of every object matching a filter, in catalogue order (accession number,
 * then object number), with no limit. Used by CSV export.
 */
export async function orderedIds(f: ObjectFilters): Promise<number[]> {
  const rows = await db()
    .select({ id: o.id })
    .from(o)
    .where(filterWhere(f))
    .orderBy(asc(o.accessionSortKey), asc(o.objectNumber), asc(o.id));
  return rows.map((r) => r.id);
}

/** Ids of every object matching a filter (for "select all matching"). */
export async function matchingIds(
  f: ObjectFilters,
  limit = 5000,
): Promise<number[]> {
  const rows = await db()
    .select({ id: o.id })
    .from(o)
    .where(filterWhere(f))
    .limit(limit);
  return rows.map((r) => r.id);
}

// ---------------------------------------------------------------------------
// One record
// ---------------------------------------------------------------------------

export async function getObjectByNumber(objectNumber: string) {
  const [row] = await db()
    .select()
    .from(o)
    .where(eq(o.objectNumber, objectNumber));
  if (!row) return null;
  const ids = [
    row.entryPartyId,
    row.acquisitionPartyId,
    row.exitPartyId,
  ].filter((x): x is number => !!x);
  const userIds = [
    row.createdBy,
    row.updatedBy,
    row.decisionBy,
    row.accessionedBy,
    row.exitStartedBy,
    row.exitedBy,
  ].filter((x): x is string => !!x);
  const [parties, users, parent, parts, group, events] = await Promise.all([
    ids.length
      ? db().select().from(schema.party).where(inArray(schema.party.id, ids))
      : [],
    userIds.length
      ? db()
          .select({ id: schema.user.id, name: schema.user.name })
          .from(schema.user)
          .where(inArray(schema.user.id, userIds))
      : [],
    row.parentId
      ? db()
          .select({
            id: o.id,
            objectNumber: o.objectNumber,
            accessionNumber: o.accessionNumber,
            title: o.title,
          })
          .from(o)
          .where(eq(o.id, row.parentId))
      : [],
    db()
      .select({
        id: o.id,
        objectNumber: o.objectNumber,
        accessionNumber: o.accessionNumber,
        title: o.title,
        status: o.status,
        locationId: o.currentLocationId,
      })
      .from(o)
      .where(and(eq(o.parentId, row.id), ne(o.status, "deleted")))
      .orderBy(asc(o.accessionSortKey), asc(o.objectNumber)),
    row.collectionGroupId
      ? db()
          .select({
            id: schema.collectionGroup.id,
            name: schema.collectionGroup.name,
          })
          .from(schema.collectionGroup)
          .where(eq(schema.collectionGroup.id, row.collectionGroupId))
      : [],
    db()
      .select({
        id: schema.procedureEvent.id,
        type: schema.procedureEvent.type,
        at: schema.procedureEvent.at,
        eventDate: schema.procedureEvent.eventDate,
        notes: schema.procedureEvent.notes,
        details: schema.procedureEvent.details,
        firstName: schema.user.firstName,
        lastName: schema.user.lastName,
      })
      .from(schema.procedureEvent)
      .leftJoin(schema.user, eq(schema.user.id, schema.procedureEvent.userId))
      .where(eq(schema.procedureEvent.objectId, row.id))
      .orderBy(desc(schema.procedureEvent.at), desc(schema.procedureEvent.id)),
  ]);
  const userName = (id: string | null) =>
    users.find((u) => u.id === id)?.name ?? null;
  return {
    object: row,
    entryParty: parties.find((p) => p.id === row.entryPartyId) ?? null,
    acquisitionParty:
      parties.find((p) => p.id === row.acquisitionPartyId) ?? null,
    exitParty: parties.find((p) => p.id === row.exitPartyId) ?? null,
    parent: parent[0] ?? null,
    parts,
    group: group[0] ?? null,
    events,
    names: {
      createdBy: userName(row.createdBy),
      updatedBy: userName(row.updatedBy),
      decisionBy: userName(row.decisionBy),
      accessionedBy: userName(row.accessionedBy),
      exitStartedBy: userName(row.exitStartedBy),
      exitedBy: userName(row.exitedBy),
    },
  };
}

export async function objectChangeLog(id: number) {
  return db()
    .select({
      id: schema.auditLog.id,
      at: schema.auditLog.at,
      table: schema.auditLog.tableName,
      action: schema.auditLog.action,
      changes: schema.auditLog.changes,
      note: schema.auditLog.note,
      firstName: schema.user.firstName,
      lastName: schema.user.lastName,
    })
    .from(schema.auditLog)
    .leftJoin(schema.user, eq(schema.user.id, schema.auditLog.userId))
    .where(
      or(
        and(
          eq(schema.auditLog.tableName, "object"),
          eq(schema.auditLog.recordId, String(id)),
        ),
        // Stories and attachments belong to the object, so their changes show here too.
        sql`(${schema.auditLog.tableName} = 'story' AND ${schema.auditLog.recordId} IN (SELECT id::text FROM ${schema.story} WHERE object_id = ${id}))`,
        sql`(${schema.auditLog.tableName} = 'attachment' AND ${schema.auditLog.recordId} IN (SELECT id::text FROM ${schema.attachment} WHERE object_id = ${id}))`,
      ),
    )
    .orderBy(desc(schema.auditLog.id))
    .limit(200);
}

/** Small object picker data (for "Part of"), searching by number or title. */
export async function findObjects(q: string, limit = 20) {
  const like = `%${q.trim().replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  return db()
    .select({
      id: o.id,
      objectNumber: o.objectNumber,
      accessionNumber: o.accessionNumber,
      title: o.title,
    })
    .from(o)
    .where(
      and(
        ne(o.status, "deleted"),
        or(
          ilike(o.objectNumber, like),
          ilike(o.accessionNumber, like),
          ilike(o.title, like),
        ),
      ),
    )
    .orderBy(asc(o.objectNumber))
    .limit(limit);
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export async function dashboardCounts(waitingDays: number, year: number) {
  const inEntry = and(
    inArray(o.status, ["received", "under_review"]),
    notBorrowedSql(o.id),
  );
  const records = await getSetting("records");
  const valuationYears = records.valuationYears ?? 5;
  const accessioned = eq(o.status, "accessioned");
  // Every number in one pass over the object table.
  const [[c], last] = await Promise.all([
    db()
      .select({
        received: countIf(and(eq(o.status, "received"), notBorrowedSql(o.id))),
        review: countIf(
          and(
            eq(o.status, "under_review"),
            isNull(o.decision),
            notBorrowedSql(o.id),
          ),
        ),
        waiting: countIf(
          and(
            inEntry,
            isNull(o.decision),
            sql`${o.entryDate} < (current_date - ${waitingDays}::int)`,
          ),
        ),
        approved: countIf(and(inEntry, eq(o.decision, "approved"))),
        declined: countIf(and(inEntry, eq(o.decision, "declined"))),
        accessioned: countIf(accessioned),
        accessionedYear: countIf(
          and(
            accessioned,
            sql`extract(year from ${o.accessionedAt}) = ${year}`,
          ),
        ),
        missingCore: countIf(
          and(
            accessioned,
            or(
              isNull(o.objectTypeId),
              isNull(o.description),
              eq(o.description, ""),
            ),
          ),
        ),
        noImage: countIf(
          and(
            accessioned,
            sql`NOT EXISTS (SELECT 1 FROM ${schema.media} m WHERE m.object_id = ${o.id} AND m.is_primary AND m.active)`,
          ),
        ),
        publicCount: countIf(and(accessioned, eq(o.visibility, "public"))),
        inIntake: countIf(
          records.intakeLocationId
            ? and(
                eq(o.currentLocationId, records.intakeLocationId),
                ne(o.status, "deleted"),
                ne(o.status, "exited"),
              )
            : sql`false`,
        ),
        valuationOld: countIf(
          and(
            accessioned,
            sql`EXISTS (SELECT 1 FROM ${schema.valuation} v WHERE v.object_id = ${o.id} AND v.active)`,
            sql`NOT EXISTS (SELECT 1 FROM ${schema.valuation} v WHERE v.object_id = ${o.id} AND v.active AND v.valued_on > current_date - make_interval(years => ${valuationYears}::int))`,
          ),
        ),
      })
      .from(o),
    db()
      .select({ a: o.accessionNumber })
      .from(o)
      .where(isNotNull(o.accessionedAt))
      .orderBy(desc(o.accessionedAt), desc(o.accessionSortKey))
      .limit(1),
  ]);
  const {
    received,
    review,
    waiting,
    approved,
    declined,
    accessionedYear,
    missingCore,
    noImage,
    publicCount,
    inIntake,
    valuationOld,
  } = c;
  return {
    received,
    review,
    waiting,
    approved,
    declined,
    accessioned: c.accessioned,
    accessionedYear,
    missingCore,
    noImage,
    publicCount,
    inIntake,
    valuationOld,
    lastAccession: last[0]?.a ?? null,
  };
}
