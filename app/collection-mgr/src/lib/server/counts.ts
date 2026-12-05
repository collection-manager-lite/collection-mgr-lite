/**
 * SQL helpers for counting several things in one pass over a table (capacity work, the Team,
 * 4 December 2026).
 */

import { sql, type SQL } from "drizzle-orm";

/**
 * A count of the rows matching a condition, for use with others in one select:
 * `db().select({ a: countIf(x), b: countIf(y) }).from(table)` reads the table
 * once instead of once per number.
 */
export function countIf(where: SQL | undefined) {
  return sql<number>`(count(*) FILTER (WHERE ${where ?? sql`true`}))::int`;
}
