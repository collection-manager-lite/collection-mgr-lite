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

export function createClient(url?: string, max = 10) {
	const { url: u, options } = connectionOptions(url);
	return postgres(u, { max, onnotice: () => {}, ...options });
}

export function createDb(url?: string): { db: Db; client: ReturnType<typeof postgres> } {
	const client = createClient(url);
	return { db: drizzle(client, { schema }), client };
}
