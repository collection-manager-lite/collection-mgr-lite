/**
 * The staff app's database connection. Everything on the server reads and writes through
 * `db()` and the Drizzle `schema` from @cml/db. The app connects as a role that cannot DELETE
 * collection data (ADR 0006).
 */

import { createDb, type Db } from '@cml/db';
import { config } from './env';

let instance: Db | null = null;

/** Shared database connection (created on first use). */
export function db(): Db {
	if (!instance) instance = createDb(config.databaseUrl).db;
	return instance;
}

export { schema } from '@cml/db';
