/**
 * Dublin Core in the open API against a real database: one object and a list, in JSON-LD and
 * XML, with wholes and parts linked and nothing Private returned. Runs only when
 * TEST_DATABASE_URL points at a migrated database (CI sets it); otherwise it is skipped.
 *
 *   TEST_DATABASE_URL=postgres://cml_app:cml_app@localhost/collection npm test -w collection-mgr -- tests/dublin-core.db.test.ts
 */
import { beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
const run = url ? describe : describe.skip;
const origin = 'https://cm.example.test';

run('Dublin Core in the open API (database)', () => {
	let api: typeof import('../src/lib/server/api.ts');
	let dbm: typeof import('../src/lib/server/db.ts');
	const tag = Math.random().toString(36).slice(2, 7).toUpperCase();
	const maker = `Maker ${tag}`;
	const num = (n: string) => `DC${tag}-${n}`;

	const sql = async <T = Record<string, unknown>>(q: string, params: unknown[] = []) => {
		const { sql: raw } = await import('drizzle-orm');
		const chunks = q.split(/\$\d+/);
		let built = raw.raw(chunks[0]);
		for (let i = 1; i < chunks.length; i++) built = raw`${built}${params[i - 1]}${raw.raw(chunks[i])}`;
		return (await dbm.db().execute(built)) as unknown as T[];
	};
	const add = async (n: string, visibility: string, parentId: number | null, locationId: number) => {
		const [{ id }] = await sql<{ id: number }>(
			`INSERT INTO object (object_number, accession_number, title, maker, description, subject_tags, status, visibility, parent_id, current_location_id, accessioned_at) VALUES ($1, $2, $3, $4, $5, ARRAY['Tea'], 'accessioned', $6::visibility, $7, $8, now()) RETURNING id`,
			[num(n), `DC${tag}.${n}`, `Teapot ${n} & lid`, maker, `Description ${n}`, visibility, parentId, locationId]
		);
		return id;
	};

	beforeAll(async () => {
		process.env.DATABASE_URL = url;
		dbm = await import('../src/lib/server/db.ts');
		api = await import('../src/lib/server/api.ts');
		const [{ id: loc }] = await sql<{ id: number }>(`INSERT INTO location (code, name) VALUES ($1, $2) RETURNING id`, [`DC${tag}`, `Test shelf ${tag}`]);
		const whole = await add('1', 'public', null, loc);
		await add('2', 'public', whole, loc);
		await add('3', 'private', null, loc);
	});

	it('gives one Public object as JSON-LD, linked to its part', async () => {
		const res = (await api.dublinCoreObject(num('1'), origin, 'json'))!;
		expect(res.headers.get('Content-Type')).toContain('application/json');
		const j = await res.json();
		expect(j['@id']).toBe(`${origin}/api/v1/objects/${num('1')}`);
		expect(j.title).toEqual([`Teapot 1 & lid`]);
		expect(j.creator).toEqual([maker]);
		expect(j.type[0]).toBe('PhysicalObject');
		expect(j.identifier).toContain(num('1'));
		expect(j.relation).toContain(`${origin}/api/v1/objects/${num('2')}`);
	});

	it('gives the same object as oai_dc XML', async () => {
		const res = (await api.dublinCoreObject(num('1'), origin, 'xml'))!;
		expect(res.headers.get('Content-Type')).toContain('application/xml');
		const x = await res.text();
		expect(x).toContain('<dc:title>Teapot 1 &amp; lid</dc:title>');
	});

	it('never returns a Private object', async () => {
		expect(await api.dublinCoreObject(num('3'), origin, 'json')).toBeNull();
		const res = await api.dublinCoreList({ maker, page: 1, pageSize: 20 }, origin, 'json');
		const j = await res.json();
		expect(j.total).toBe(2);
		expect(j.items.map((i: { identifier: string[] }) => i.identifier.find((v) => v.startsWith('DC')))).toEqual([num('1'), num('2')]);
	});

	it('links a part to its whole in a list, and pages in XML', async () => {
		const j = await (await api.dublinCoreList({ maker, page: 1, pageSize: 20 }, origin, 'json')).json();
		expect(j.items[1].relation).toContain(`${origin}/api/v1/objects/${num('1')}`);
		const x = await (await api.dublinCoreList({ maker, page: 1, pageSize: 1 }, origin, 'xml')).text();
		expect(x).toContain('total="2" page="1" pageSize="1" pages="2"');
		expect(x).toContain(`next="${origin}/api/v1/dublin-core?maker=${encodeURIComponent(maker).replace(/%20/g, '+')}&amp;page=2&amp;pageSize=1&amp;format=xml"`);
		expect(x.match(/<oai_dc:dc>/g)).toHaveLength(1);
	});
});
