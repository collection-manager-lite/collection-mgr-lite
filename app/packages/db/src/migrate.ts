/**
 * Runs database migrations, then the seed files that cannot run inside a
 * migration (sql/seed-hazard-types.sql), then (for the bundled database) applies
 * the permission rules from sql/grants.sql.
 *
 * Usage: node src/migrate.ts
 * Env:   MIGRATION_DATABASE_URL (falls back to DATABASE_URL)
 *        APP_DB_ROLE  role the app connects as; when set, grants are applied
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createClient } from './index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

/**
 * Seeds that use enum values added by a migration. drizzle applies all pending migrations in one
 * transaction and Postgres refuses to use a newly added enum value in the transaction that added it,
 * so these run afterwards. Each one must be safe to run on every start.
 */
const SEEDS_AFTER_MIGRATIONS = ['seed-hazard-types.sql'];

/**
 * Apply every pending migration and the seeds that follow them, then (when APP_DB_ROLE is set) the grants that stop the app role deleting collection data.
 */
export async function runMigrations(url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL) {
	const client = createClient(url, 1);
	try {
		await migrate(drizzle(client), { migrationsFolder: join(root, 'migrations') });
		for (const file of SEEDS_AFTER_MIGRATIONS) await client.unsafe(readFileSync(join(root, 'sql', file), 'utf8'));
		const role = process.env.APP_DB_ROLE;
		if (role) {
			if (!/^[a-z_][a-z0-9_]*$/.test(role)) throw new Error('APP_DB_ROLE must be a plain role name');
			const sql = readFileSync(join(root, 'sql', 'grants.sql'), 'utf8').replaceAll(':app_role', role);
			await client.unsafe(sql);
		}
	} finally {
		await client.end();
	}
}

if (import.meta.url === `file://${process.argv[1]}`) {
	runMigrations()
		.then(() => console.log('[migrate] database is up to date'))
		.catch((err) => {
			console.error('[migrate] failed:', err);
			process.exit(1);
		});
}
