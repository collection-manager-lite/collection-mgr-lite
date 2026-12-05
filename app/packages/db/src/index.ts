/**
 * @cml/db: the shared database package (ADR 0003, ADR 0006).
 *
 * Exports the Drizzle schema, the settings registry with every default (settings.ts), and
 * helpers that open a PostgreSQL connection from DATABASE_URL, including the unix socket form the
 * Docker image uses. Migrations are SQL files in ../migrations, run by migrate.ts at start up.
 * See plans/data-model.md for the tables.
 */

import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.ts';

export * as schema from './schema.ts';
export * from './settings.ts';

export type Db = PostgresJsDatabase<typeof schema>;

/**
 * Connection options from the environment.
 *
 * Inside the Docker image the bundled PostgreSQL listens only on a unix
 * socket, so DATABASE_URL looks like
 *   postgres://cml_app@localhost/collection?host=/run/postgresql
 * An external database can be used by setting DATABASE_URL to a normal URL.
 */
export function connectionOptions(url = process.env.DATABASE_URL) {
	if (!url) throw new Error('DATABASE_URL is not set');
	const parsed = new URL(url);
	const socketHost = parsed.searchParams.get('host');
	if (socketHost) {
		parsed.searchParams.delete('host');
		return {
			url: parsed.toString(),
			options: { host: socketHost, path: undefined as string | undefined }
		};
	}
	return { url, options: {} };
}

/** A postgres.js client for the given address (or DATABASE_URL), with at most `max` connections. */
export function createClient(url?: string, max = 10) {
	const { url: u, options } = connectionOptions(url);
	return postgres(u, { max, onnotice: () => {}, ...options });
}

/** A Drizzle database over a new client; the client is returned too so scripts can close it. */
export function createDb(url?: string): { db: Db; client: ReturnType<typeof postgres> } {
	const client = createClient(url);
	return { db: drizzle(client, { schema }), client };
}
