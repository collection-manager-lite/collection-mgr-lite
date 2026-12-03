/**
 * Object exit (Spectrum: Object exit). Two steps, so an exit can be prepared
 * and checked before the object actually leaves:
 *
 *   1. Start exit: reason (Admin pick list, for example Return to owner or
 *      Deaccession and disposal), who it goes to, planned date, who
 *      authorised it and a note. The object keeps its status.
 *   2. Complete exit: status becomes Exited. The record is kept, read only,
 *      and drops out of the website and counts of the collection.
 *
 * An exit in progress can be cancelled. A completed exit can be reversed by
 * an Admin (correction, or an object lent out coming back). Parts of an
 * assembly leave with their whole. Nothing is ever deleted.
 */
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
import { likePattern, type DateRange, type SortDir } from "../table";
import { alias } from "drizzle-orm/pg-core";
import { audit } from "./audit";
import { countIf } from "./counts";
import { db, schema } from "./db";
import { dateRangeSql, findOrCreateParty, ObjectRuleError } from "./objects";
import { currentLoanNumberSql } from "./loan-sql";

const o = schema.object;

export interface ExitInput {
  reasonId: number | null;
  partyName: string | null;
  exitDate: string | null;
  authorisedBy: string | null;
  note: string | null;
}

/** Objects plus their parts (all levels), skipping deleted ones. */
async function withParts(ids: number[]): Promise<number[]> {
  if (!ids.length) return [];
  const rows = (await db().execute(sql`
		WITH RECURSIVE t(id) AS (
			SELECT id FROM "object" WHERE id IN ${sql.raw(`(${ids.map(Number).join(",")})`)}
			UNION
			SELECT c.id FROM "object" c JOIN t ON c.parent_id = t.id WHERE c.status <> 'deleted'
		) SELECT id FROM t`)) as unknown as { id: number }[];
  return rows.map((r) => Number(r.id));
}

export async function startExit(
  ids: number[],
  input: ExitInput,
  userId: string,
) {
  if (!input.reasonId)
    throw new ObjectRuleError("Choose why the object is leaving.");
  const [reason] = await db()
    .select({ id: schema.lookup.id })
    .from(schema.lookup)
    .where(
      and(
        eq(schema.lookup.id, input.reasonId),
        eq(schema.lookup.list, "exit_reason"),
      ),
    );
  if (!reason) throw new ObjectRuleError("Choose a reason from the list.");
  const all = await withParts(ids);
  const rows = await db()
    .select({
      id: o.id,
      status: o.status,
      started: o.exitStartedAt,
      decision: o.decision,
      entryPartyId: o.entryPartyId,
      loan: currentLoanNumberSql(o.id),
    })
    .from(o)
    .where(inArray(o.id, all));
  const onLoan = rows.filter(
    (r) => r.loan && r.status !== "deleted" && r.status !== "exited",
  );
  if (
    onLoan.length &&
    onLoan.length ===
      rows.filter(
        (r) => r.status !== "deleted" && r.status !== "exited" && !r.started,
      ).length
  )
    throw new ObjectRuleError(
      `On loan ${onLoan[0].loan}. Objects on a loan leave and come back through the loan, not Object exit.`,
    );
  const ok = rows.filter(
    (r) =>
      r.status !== "deleted" && r.status !== "exited" && !r.started && !r.loan,
  );
  if (!ok.length)
    throw new ObjectRuleError(
      "These objects have already left, are already on their way out, or were deleted.",
    );
  const partyId = input.partyName?.trim()
    ? await findOrCreateParty({ name: input.partyName.trim() }, userId)
    : null;
  const now = new Date();
  for (const r of ok) {
    await db()
      .update(o)
      .set({
        exitStartedAt: now,
        exitStartedBy: userId,
        exitReasonId: input.reasonId,
        // A declined object goes back to whoever brought it in, unless someone else is named.
        exitPartyId:
          partyId ?? (r.decision === "declined" ? r.entryPartyId : null),
        exitDate: input.exitDate,
        exitAuthorisedBy: input.authorisedBy?.trim() || null,
        exitNote: input.note?.trim() || null,
        updatedBy: userId,
      })
      .where(eq(o.id, r.id));
    await db()
      .insert(schema.procedureEvent)
      .values({
        objectId: r.id,
        type: "exit_start",
        userId,
        eventDate: input.exitDate,
        notes: input.note?.trim() || null,
        details: { reasonId: input.reasonId },
      });
    await audit({
      userId,
      table: "object",
      recordId: r.id,
      action: "exit-start",
      changes: { exitReasonId: { before: null, after: input.reasonId } },
    });
  }
  return ok.length;
}

export async function cancelExit(id: number, userId: string) {
  const [r] = await db()
    .select({ status: o.status, started: o.exitStartedAt })
    .from(o)
    .where(eq(o.id, id));
  if (!r?.started || r.status === "exited")
    throw new ObjectRuleError("There is no exit in progress to cancel.");
  const all = await withParts([id]);
  const rows = await db()
    .select({ id: o.id, status: o.status, started: o.exitStartedAt })
    .from(o)
    .where(inArray(o.id, all));
  for (const row of rows.filter((x) => x.started && x.status !== "exited")) {
    await db()
      .update(o)
      .set({
        exitStartedAt: null,
        exitStartedBy: null,
        exitReasonId: null,
        exitPartyId: null,
        exitDate: null,
        exitAuthorisedBy: null,
        exitNote: null,
        updatedBy: userId,
      })
      .where(eq(o.id, row.id));
    await db()
      .insert(schema.procedureEvent)
      .values({ objectId: row.id, type: "exit_cancel", userId });
    await audit({
      userId,
      table: "object",
      recordId: row.id,
      action: "exit-cancel",
    });
  }
}

/** Complete exits in progress: the objects become Exited and read only. */
export async function completeExit(
  ids: number[],
  exitDate: string | null,
  userId: string,
) {
  const all = await withParts(ids);
  const rows = await db()
    .select({
      id: o.id,
      status: o.status,
      started: o.exitStartedAt,
      date: o.exitDate,
    })
    .from(o)
    .where(inArray(o.id, all));
  const ok = rows.filter(
    (r) => r.started && r.status !== "exited" && r.status !== "deleted",
  );
  if (!ok.length)
    throw new ObjectRuleError(
      "Start the exit first, then complete it when the object has left.",
    );
  const now = new Date();
  for (const r of ok) {
    const date = exitDate ?? r.date ?? null;
    await db()
      .update(o)
      .set({
        status: "exited",
        statusBeforeExit: r.status,
        exitedAt: now,
        exitedBy: userId,
        exitDate: date,
        updatedBy: userId,
      })
      .where(eq(o.id, r.id));
    await db()
      .insert(schema.procedureEvent)
      .values({ objectId: r.id, type: "exit", userId, eventDate: date });
    await audit({
      userId,
      table: "object",
      recordId: r.id,
      action: "exit",
      changes: { status: { before: r.status, after: "exited" } },
    });
  }
  return ok.length;
}

/** Admin: undo a completed exit (correction, or a loan coming back). */
export async function reverseExit(id: number, reason: string, userId: string) {
  if (!reason.trim())
    throw new ObjectRuleError("Say why the exit is being reversed.");
  const all = await withParts([id]);
  const rows = await db()
    .select({ id: o.id, status: o.status, before: o.statusBeforeExit })
    .from(o)
    .where(inArray(o.id, all));
  const exited = rows.filter((r) => r.status === "exited");
  if (!exited.some((r) => r.id === id))
    throw new ObjectRuleError("This object has not exited.");
  for (const r of exited) {
    const back = r.before ?? "accessioned";
    await db()
      .update(o)
      .set({
        status: back,
        statusBeforeExit: null,
        exitedAt: null,
        exitedBy: null,
        exitStartedAt: null,
        exitStartedBy: null,
        exitReasonId: null,
        exitPartyId: null,
        exitDate: null,
        exitAuthorisedBy: null,
        exitNote: null,
        updatedBy: userId,
      })
      .where(eq(o.id, r.id));
    await db()
      .insert(schema.procedureEvent)
      .values({
        objectId: r.id,
        type: "exit_reverse",
        userId,
        notes: reason.trim(),
      });
    await audit({
      userId,
      table: "object",
      recordId: r.id,
      action: "exit-reverse",
      changes: { status: { before: "exited", after: back } },
      note: reason.trim(),
    });
  }
}

// ---------------------------------------------------------------------------
// Lists and counts
// ---------------------------------------------------------------------------

export type ExitTab = "declined" | "progress" | "done";

/** Columns the Exits tables can sort by. */
export const EXIT_SORTS = [
  "number",
  "title",
  "owner",
  "decided",
  "reason",
  "to",
  "date",
] as const;
export type ExitSortKey = (typeof EXIT_SORTS)[number];

export interface ExitListOptions {
  orderBy?: { key: ExitSortKey; dir: SortDir } | null;
  numberLike?: string;
  titleLike?: string;
  /** The owner who brought a declined object in. */
  ownerLike?: string;
  /** Where an exiting object is going. */
  toLike?: string;
  reasonId?: number | null;
  /** Date filters: when a declined object was declined, and when an exit is or was due to leave. */
  decidedRange?: DateRange | null;
  dateRange?: DateRange | null;
  timeZone?: string;
}

export async function listExits(
  tab: ExitTab,
  page = 1,
  pageSize = 50,
  opts: ExitListOptions = {},
) {
  const reasonL = alias(schema.lookup, "reason_l");
  const ownerName = sql<
    string | null
  >`(SELECT p.name FROM ${schema.party} p WHERE p.id = ${o.entryPartyId})`;
  const conds: (SQL | undefined)[] = [
    tab === "declined"
      ? and(
          inArray(o.status, ["received", "under_review"]),
          eq(o.decision, "declined"),
          isNull(o.exitStartedAt),
        )
      : tab === "progress"
        ? and(
            isNotNull(o.exitStartedAt),
            ne(o.status, "exited"),
            ne(o.status, "deleted"),
          )
        : eq(o.status, "exited"),
  ];
  if (opts.numberLike?.trim())
    conds.push(
      or(
        ilike(o.objectNumber, likePattern(opts.numberLike)),
        ilike(o.accessionNumber, likePattern(opts.numberLike)),
      ),
    );
  if (opts.titleLike?.trim())
    conds.push(ilike(o.title, likePattern(opts.titleLike)));
  if (opts.ownerLike?.trim())
    conds.push(sql`${ownerName} ILIKE ${likePattern(opts.ownerLike)}`);
  if (opts.toLike?.trim())
    conds.push(
      sql`EXISTS (SELECT 1 FROM ${schema.party} p WHERE p.id = ${o.exitPartyId} AND p.name ILIKE ${likePattern(opts.toLike)})`,
    );
  if (opts.reasonId) conds.push(eq(o.exitReasonId, opts.reasonId));
  const tz = opts.timeZone ?? "UTC";
  conds.push(dateRangeSql(o.decisionAt, opts.decidedRange, tz));
  // The planned leaving date, or the day it actually left when no date was planned.
  conds.push(
    dateRangeSql(
      sql`coalesce(${o.exitDate}, (${o.exitedAt} AT TIME ZONE ${tz})::date)`,
      opts.dateRange,
    ),
  );
  const where = and(...conds);
  const sortExpr: Record<ExitSortKey, SQL | AnyColumn> = {
    number: sql`coalesce(${o.accessionSortKey}, ${o.objectNumber})`,
    title: sql`lower(${o.title})`,
    owner: sql`lower(${ownerName})`,
    decided: o.decisionAt,
    reason: sql`lower(${reasonL.label})`,
    to: sql`lower(${schema.party.name})`,
    date: sql`coalesce(${o.exitDate}::timestamptz, ${o.exitedAt})`,
  };
  const by = opts.orderBy;
  const order = by
    ? [
        by.dir === "desc"
          ? sql`${sortExpr[by.key]} DESC NULLS LAST`
          : sql`${sortExpr[by.key]} ASC NULLS LAST`,
        asc(o.id),
      ]
    : tab === "done"
      ? [desc(o.exitedAt), desc(o.id)]
      : tab === "progress"
        ? [asc(o.exitDate), asc(o.exitStartedAt)]
        : [asc(o.decisionAt)];
  const [rows, [{ total }]] = await Promise.all([
    db()
      .select({
        id: o.id,
        objectNumber: o.objectNumber,
        accessionNumber: o.accessionNumber,
        title: o.title,
        status: o.status,
        decision: o.decision,
        decisionAt: o.decisionAt,
        parentId: o.parentId,
        exitStartedAt: o.exitStartedAt,
        exitDate: o.exitDate,
        exitedAt: o.exitedAt,
        exitNote: o.exitNote,
        exitAuthorisedBy: o.exitAuthorisedBy,
        reason: reasonL.label,
        partyName: schema.party.name,
        entryPartyName: ownerName,
      })
      .from(o)
      .leftJoin(reasonL, eq(reasonL.id, o.exitReasonId))
      .leftJoin(schema.party, eq(schema.party.id, o.exitPartyId))
      .where(where)
      .orderBy(...order)
      .limit(pageSize)
      .offset((Math.max(1, page) - 1) * pageSize),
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

export async function exitCounts(year: number) {
  const inProgress = and(
    isNotNull(o.exitStartedAt),
    ne(o.status, "exited"),
    ne(o.status, "deleted"),
  );
  // One pass over the object table for every number.
  const [c] = await db()
    .select({
      declined: countIf(
        and(
          inArray(o.status, ["received", "under_review"]),
          eq(o.decision, "declined"),
          isNull(o.exitStartedAt),
        ),
      ),
      progress: countIf(inProgress),
      overdue: countIf(and(inProgress, sql`${o.exitDate} < current_date`)),
      exitedYear: countIf(
        and(
          eq(o.status, "exited"),
          sql`extract(year from ${o.exitedAt}) = ${year}`,
        ),
      ),
      exited: countIf(eq(o.status, "exited")),
    })
    .from(o);
  return c;
}

/** The exit reason whose name suggests a return to the owner, for declined objects. */
export async function returnReasonId(): Promise<number | null> {
  const rows = await db()
    .select({ id: schema.lookup.id, label: schema.lookup.label })
    .from(schema.lookup)
    .where(
      and(
        eq(schema.lookup.list, "exit_reason"),
        eq(schema.lookup.active, true),
      ),
    )
    .orderBy(asc(schema.lookup.sortOrder));
  return rows.find((r) => /return/i.test(r.label))?.id ?? rows[0]?.id ?? null;
}
