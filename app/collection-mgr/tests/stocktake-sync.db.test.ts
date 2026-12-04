/**
 * Stocktake sync against a real database: resends, shared phones, phone check ins, scans that
 * arrive after Finish, and Finish racing a sync. Runs only when TEST_DATABASE_URL points at a
 * migrated database (CI sets it); otherwise it is skipped.
 *
 *   TEST_DATABASE_URL=postgres://postgres@localhost/collection npm test
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
const run = url ? describe : describe.skip;

type Mod = typeof import('../src/lib/server/stocktake.ts');
type DbMod = typeof import('../src/lib/server/db.ts');

run('stocktake sync (database)', () => {
	let st: Mod;
	let dbm: DbMod;
	const tag = Math.random().toString(36).slice(2, 8).toUpperCase();
	const users = [`test-${tag}-a`, `test-${tag}-b`];
	let locationId = 0;
	let objectIds: number[] = [];
	const objectNumbers = [1, 2, 3].map((n) => `T${tag}-${n}`);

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
		st = await import('../src/lib/server/stocktake.ts');
		for (const id of users) {
			await sql(`INSERT INTO "user" (id, name, first_name, last_name, email) VALUES ($1, $2, 'Test', $3, $4)`, [id, `Test ${id}`, id.slice(-1).toUpperCase(), `${id}@example.test`]);
		}
		[{ id: locationId }] = await sql<{ id: number }>(`INSERT INTO location (code, name) VALUES ($1, $2) RETURNING id`, [`T${tag}`, `Test shelf ${tag}`]);
		objectIds = [];
		for (const n of objectNumbers) {
			const [{ id }] = await sql<{ id: number }>(`INSERT INTO object (object_number, title, current_location_id, status) VALUES ($1, $2, $3, 'received') RETURNING id`, [n, `Test object ${n}`, locationId]);
			objectIds.push(id);
		}
	});

	afterAll(async () => {
		// Test rows stay (the app never deletes), marked by their tag.
	});

	const scan = (clientId: string, objectId: number, userId?: string) => ({
		clientId,
		action: 'found' as const,
		objectId,
		method: 'scan' as const,
		locationId,
		happenedAt: new Date().toISOString(),
		userId: userId ?? null
	});

	it('counts a resent scan once', async () => {
		const s = await st.startStocktake({ locationId, includeSublocations: true, name: `Resend ${tag}`, notes: null }, users[0]);
		const id = s.id as number;
		const c = `resend-${tag}-0001`;
		const [first] = await st.recordEvents(id, [scan(c, objectIds[0])], users[0]);
		const [again] = await st.recordEvents(id, [scan(c, objectIds[0])], users[0]);
		expect(first.outcome).toBe('applied');
		expect(again.outcome).toBe('applied');
		expect(again.message).toBe('Already saved.');
		const [{ n }] = await sql<{ n: number }>(`SELECT count(*)::int AS n FROM stocktake_event WHERE client_id = $1`, [c]);
		expect(n).toBe(1);
	});

	it('keeps scans made by someone else on a shared phone for them', async () => {
		const s = await st.startStocktake({ locationId, includeSublocations: true, name: `Shared ${tag}`, notes: null }, users[0]);
		const c = `shared-${tag}-0001`;
		const [r] = await st.recordEvents(s.id as number, [scan(c, objectIds[0], users[1])], users[0]);
		expect(r.outcome).toBe('other_person');
		const [{ n }] = await sql<{ n: number }>(`SELECT count(*)::int AS n FROM stocktake_event WHERE client_id = $1`, [c]);
		expect(n).toBe(0);
		const [mine] = await st.recordEvents(s.id as number, [scan(c, objectIds[0], users[1])], users[1]);
		expect(mine.outcome).toBe('applied');
	});

	it('records phone check ins, updating each phone in place', async () => {
		const s = await st.startStocktake({ locationId, includeSublocations: true, name: `Phones ${tag}`, notes: null }, users[0]);
		const id = s.id as number;
		const device = st.readCheckIn({ id: `dev-${tag}-0001`, waiting: 4, oldestWaitingAt: '2026-12-04T01:00:00Z', clockOffsetMs: 180000 }, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')!;
		await st.checkIn(id, users[0], device);
		await st.checkIn(id, users[0], { ...device, waiting: 1 });
		const list = await st.stocktakeDevices(id);
		expect(list).toHaveLength(1);
		expect(list[0]).toMatchObject({ waiting: 1, clockOffsetMs: 180000, phone: 'iPhone' });
		expect(st.readCheckIn({ id: 'bad id!' }, null)).toBeNull();
	});

	it('lists scans that arrive after Finish without counting them', async () => {
		const s = await st.startStocktake({ locationId, includeSublocations: true, name: `Late ${tag}`, notes: null }, users[0]);
		const id = s.id as number;
		await st.recordEvents(id, [scan(`late-${tag}-0001`, objectIds[0])], users[0]);
		const before = await st.finishStocktake(id, users[0]);
		expect(before.found).toBe(1);
		const [late] = await st.recordEvents(id, [scan(`late-${tag}-0002`, objectIds[1])], users[0]);
		expect(late.outcome).toBe('late');
		const list = await st.lateScans(id);
		expect(list.map((l) => l.objectId)).toContain(objectIds[1]);
		const row = list.find((l) => l.objectId === objectIds[1])!;
		expect(row.missingHere).toBe(true);
		await st.markFound(objectIds[1], locationId, 'test', users[0]);
		expect((await st.lateScans(id)).find((l) => l.objectId === objectIds[1])!.missingHere).toBe(false);
		const [{ found_count }] = await sql<{ found_count: number }>(`SELECT found_count FROM stocktake WHERE id = $1`, [id]);
		expect(found_count).toBe(1);
	});

	it('brings the condition and its note onto the object when the stocktake finishes', async () => {
		const [{ id: conditionId }] = await sql<{ id: number }>(`SELECT id FROM lookup WHERE list = 'condition' AND active ORDER BY id LIMIT 1`);
		const s = await st.startStocktake({ locationId, includeSublocations: true, name: `Condition ${tag}`, notes: null }, users[0]);
		const id = s.id as number;
		await st.recordEvents(id, [{ ...scan(`cond-${tag}-0001`, objectIds[2]), conditionId, note: 'Chip on rim' }], users[0]);
		await st.finishStocktake(id, users[0]);
		const [o] = await sql<{ condition_id: number; condition_note: string; condition_date: string | null }>(`SELECT condition_id, condition_note, condition_date::text FROM object WHERE id = $1`, [objectIds[2]]);
		expect(o).toMatchObject({ condition_id: conditionId, condition_note: 'Chip on rim' });
		expect(o.condition_date).not.toBeNull();
		const [{ n }] = await sql<{ n: number }>(`SELECT count(*)::int AS n FROM audit_log WHERE table_name = 'object' AND record_id = $1 AND changes ? 'conditionNote'`, [String(objectIds[2])]);
		expect(n).toBe(1);
	});

	it('never lets a scan land between Finish counting and closing', async () => {
		for (let round = 0; round < 5; round++) {
			const s = await st.startStocktake({ locationId, includeSublocations: true, name: `Race ${tag} ${round}`, notes: null }, users[0]);
			const id = s.id as number;
			const events = objectIds.map((oid, i) => scan(`race-${tag}-${round}-${i}`, oid));
			const [results, totals] = await Promise.all([st.recordEvents(id, events, users[1]), st.finishStocktake(id, users[0])]);
			const applied = results.filter((r) => r.outcome === 'applied').length;
			const late = results.filter((r) => r.outcome === 'late').length;
			expect(applied + late).toBe(events.length);
			// Everything applied was counted by Finish; nothing was applied after it.
			expect(totals.found).toBe(applied);
		}
	});
});
