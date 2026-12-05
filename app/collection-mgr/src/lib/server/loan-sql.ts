/**
 * Small SQL pieces about loans that object lists, counts and reminders share.
 * Kept apart from loans.ts so objects.ts can use them without a circular import.
 */
import { Column, getTableName, sql, type AnyColumn, type SQL } from 'drizzle-orm';

/**
 * Always write the column with its table name. Drizzle leaves the table off in the select list of
 * a query without joins, and inside these subqueries a bare "id" would mean the loan tables' id.
 */
function ref(c: SQL | AnyColumn): SQL {
	return c instanceof Column ? sql.raw(`"${getTableName(c.table)}"."${c.name}"`) : sql`${c}`;
}

/**
 * The object is borrowed: it is on a loan in (any status but cancelled). Borrowed objects are not
 * offered to the collection, so they stay out of the Object entry queue, its counts and its reminder.
 */
export function isBorrowedSql(objectId: SQL | AnyColumn): SQL {
	return sql`EXISTS (SELECT 1 FROM "loan_object" lo JOIN "loan" l ON l.id = lo.loan_id WHERE lo.object_id = ${ref(objectId)} AND lo.active AND l.direction = 'in' AND l.status <> 'cancelled')`;
}

/** SQL condition: the object is not currently borrowed on an open loan in. */
export function notBorrowedSql(objectId: SQL | AnyColumn): SQL {
	return sql`NOT ${isBorrowedSql(objectId)}`;
}

/** Loans that hold an object now: a loan out that is Out, or a loan in that is not finished. */
const CURRENT = sql.raw(`((l.direction = 'out' AND l.status = 'active') OR (l.direction = 'in' AND l.status IN ('requested', 'agreed', 'active')))`);

/** Number of the loan holding the object now (for the On loan and Borrowed badges), or null. */
export function currentLoanNumberSql(objectId: SQL | AnyColumn) {
	return sql<string | null>`(SELECT l.loan_number FROM "loan_object" lo JOIN "loan" l ON l.id = lo.loan_id WHERE lo.object_id = ${ref(objectId)} AND lo.active AND ${CURRENT} ORDER BY l.id DESC LIMIT 1)`;
}

/** Direction of that loan: 'out' (On loan) or 'in' (Borrowed), or null. */
export function currentLoanDirectionSql(objectId: SQL | AnyColumn) {
	return sql<'out' | 'in' | null>`(SELECT l.direction::text FROM "loan_object" lo JOIN "loan" l ON l.id = lo.loan_id WHERE lo.object_id = ${ref(objectId)} AND lo.active AND ${CURRENT} ORDER BY l.id DESC LIMIT 1)`;
}
