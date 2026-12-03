import { createDb, type Db } from '@cml/db';
import { config } from './env';

let instance: Db | null = null;

/** Shared database connection (created on first use). */
export function db(): Db {
	if (!instance) instance = createDb(config.databaseUrl).db;
	return instance;
}

export { schema } from '@cml/db';
