/**
 * Hazard flags against a real database: the starting Hazard types list is seeded after the
 * migrations, an object's hazards save through updateObject with their change history, the
 * Objects list "Hazardous" filter finds them, and the public view never carries them.
 * Runs only when TEST_DATABASE_URL points at a migrated database (CI sets it); otherwise skipped.
 *
 *   TEST_DATABASE_URL=postgres://cml_app:cml_app@localhost/collection npm test -w collection-mgr -- tests/hazards.db.test.ts
 */
import { beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
const run = url ? describe : describe.skip;

run('hazard flags (database)', () => {
	let dbm: typeof import('../src/lib/server/db.ts');
	let objects: typeof import('../src/lib/server/objects.ts');
	const tag = Math.random().toString(36).slice(2, 7).toUpperCase();
	let objectId = 0;
	let hazardIds: number[] = [];

	const sql = async <T = Record<string, unknown>>(q: string, params: unknown[] = []) => {
		const { sql: raw } = await import('drizzle-orm');
		const chunks = q.split(/\$\d+/);
		let built = raw.raw(chunks[0]);
		for (let i = 1; i < chunks.length; i++) built = raw`${built}${params[i - 1]}${raw.raw(chunks[i])}`;
		return (await dbm.db().execute(built)) as unknown as T[];
	};

	beforeAll(async () => {
		process.env.DATABASE_URL = url;
		dbm = await import('../src/lib/server/db.ts');
		objects = await import('../src/lib/server/objects.ts');
		const [{ id: loc }] = await sql<{ id: number }>(`INSERT INTO location (code, name) VALUES ($1, $2) RETURNING id`, [`HZ${tag}`, `Hazard shelf ${tag}`]);
		[{ id: objectId }] = await sql<{ id: number }>(
			`INSERT INTO object (object_number, accession_number, title, status, visibility, current_location_id, accessioned_at) VALUES ($1, $2, $3, 'accessioned', 'public', $4, now()) RETURNING id`,
			[`HZ${tag}-1`, `HZ${tag}.1`, `Mantel clock ${tag}`, loc]
		);
		hazardIds = (await sql<{ id: number }>(`SELECT id FROM lookup WHERE list = 'hazard' AND label IN ('Asbestos', 'Radioactive (ionising)') ORDER BY label`)).map((r) => r.id);
	});

	it('seeds the starting Hazard types with handling notes', async () => {
		const rows = await sql<{ label: string; note: string | null }>(`SELECT label, note FROM lookup WHERE list = 'hazard'`);
		expect(rows.length).toBeGreaterThanOrEqual(15);
		expect(rows.find((r) => r.label === 'Asbestos')?.note).toMatch(/asbestos assessor/);
		expect(hazardIds).toHaveLength(2);
	});

	it('saves hazards and handling notes with the change history, and filters hazardous objects', async () => {
		const userId = `hz-test-${tag.toLowerCase()}`;
		await sql(`INSERT INTO "user" (id, name, first_name, last_name, email) VALUES ($1, $2, 'Test', 'User', $3)`, [userId, userId, `${userId}@example.test`]);
		expect(await objects.updateObject(objectId, { hazardIds, hazardNote: 'Radium dial' }, userId)).toBe(true);
		const [row] = await sql<{ hazard_ids: number[]; hazard_note: string }>(`SELECT hazard_ids, hazard_note FROM object WHERE id = $1`, [objectId]);
		expect(row).toEqual({ hazard_ids: hazardIds, hazard_note: 'Radium dial' });
		const [log] = await sql<{ changes: Record<string, unknown> }>(`SELECT changes FROM audit_log WHERE table_name = 'object' AND record_id = $1 ORDER BY id DESC LIMIT 1`, [String(objectId)]);
		expect(Object.keys(log.changes).sort()).toEqual(['hazardIds', 'hazardNote']);
		const ids = await objects.matchingIds({ statuses: ['accessioned'], hazardous: true, q: `HZ${tag}` }, 10);
		expect(ids).toEqual([objectId]);
		expect(await objects.matchingIds({ statuses: ['accessioned'], hazardous: false, q: `HZ${tag}` }, 10)).toEqual([]);
		expect(await objects.matchingIds({ statuses: ['accessioned'], hazardId: hazardIds[0], q: `HZ${tag}` }, 10)).toEqual([objectId]);
	});

	it('never puts hazards in the public view', async () => {
		const cols = (await sql<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = 'public_object'`)).map((c) => c.column_name);
		expect(cols.length).toBeGreaterThan(0);
		expect(cols.filter((c) => c.includes('hazard'))).toEqual([]);
	});
});
