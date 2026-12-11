/**
 * eHive import against a real database: upload, mapping (with new user fields), dry run, import,
 * a second run that updates rather than duplicates, the "only fill empty fields" policy, images
 * from a zip with their eHive rights, and Undo. Runs only when TEST_DATABASE_URL points at a
 * migrated database (CI sets it); otherwise it is skipped.
 *
 *   TEST_DATABASE_URL=postgres://cml_app:cml_app@localhost/collection npm test -w collection-mgr -- tests/ehive-import.db.test.ts
 */
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
const run = url ? describe : describe.skip;

run('eHive import (database)', () => {
	let eh: typeof import('../src/lib/server/import-ehive.ts');
	let imp: typeof import('../src/lib/server/import.ts');
	let dbm: typeof import('../src/lib/server/db.ts');
	const tag = Math.random().toString(36).slice(2, 7).toUpperCase();
	const userId = `test-${tag}`;
	const acc = (n: number) => `EH${tag}.${n}`;
	const loc = `EH${tag}`;

	const sql = async <T = Record<string, unknown>>(q: string, params: unknown[] = []) => {
		const { sql: raw } = await import('drizzle-orm');
		const chunks = q.split(/\$\d+/);
		let built = raw.raw(chunks[0]);
		for (let i = 1; i < chunks.length; i++) built = raw`${built}${params[i - 1]}${raw.raw(chunks[i])}`;
		return (await dbm.db().execute(built)) as unknown as T[];
	};
	const csv = (rows: string[][]) => rows.map((r) => r.map((c) => (/[",\n|]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');
	const header = ['Object record id', 'Object number', 'Name/title', 'Measurements', 'Current location', 'Significance', 'Valuation', 'Valuation date', 'Rights type', 'Public', `Barcode ${tag}`];
	const report = (title1: string) =>
		new File(
			[
				csv([
					header,
					[`${tag}1`, acc(1), title1, 'h 120 mm x w 80 mm', 'Shelf 1', 'Important.', '100', '2020-01-01', 'CC-BY', 'Yes', 'B-1'],
					[`${tag}2`, acc(2), 'Spoon', '', '', '', '', '', 'All Rights Reserved', 'No', 'B-2']
				])
			],
			'ehive.csv',
			{ type: 'text/csv' }
		);
	const importBatch = async (file: File, options: Record<string, string> = { rerun: 'ehive' }) => {
		const id = await eh.createEhiveBatch(file, userId);
		await eh.saveEhiveMapping(id, { columns: { [`Barcode ${tag}`]: 'new:text' }, locations: { 'Shelf 1': loc, '(blank)': loc }, options }, userId);
		const [batch] = await sql<{ id: number }>('SELECT * FROM import_batch WHERE id = $1', [id]);
		const check = await eh.ehiveDryRun(batch as never);
		await sql(`UPDATE import_batch SET status = 'running' WHERE id = $1`, [id]);
		await imp.runImport(id, userId);
		return { id, check: check! };
	};
	const object = async (n: number) => (await sql<Record<string, unknown>>('SELECT * FROM object WHERE accession_number = $1', [acc(n)]))[0];

	beforeAll(async () => {
		process.env.DATABASE_URL = url;
		process.env.MEDIA_DIR = await mkdtemp(join(tmpdir(), 'ehive-media-'));
		dbm = await import('../src/lib/server/db.ts');
		eh = await import('../src/lib/server/import-ehive.ts');
		imp = await import('../src/lib/server/import.ts');
		await sql(`INSERT INTO "user" (id, name, first_name, last_name, email, role) VALUES ($1, $2, 'Test', 'Admin', $3, 'admin')`, [userId, userId, `${userId}@example.test`]);
		await sql(`INSERT INTO location (code, name) VALUES ($1, 'eHive test shelf')`, [loc]);
	});

	afterAll(async () => {
		await sql(`UPDATE user_field SET active = false WHERE name = $1`, [`Barcode ${tag}`]);
	});

	it('imports a report: new objects, sizes, a story, a valuation, a new user field and the eHive id', async () => {
		const { check } = await importBatch(report('Teapot'));
		expect(check.ok).toBe(true);
		expect(check.counts).toMatchObject({ add: 2, update: 0 });
		const tea = await object(1);
		expect(tea).toMatchObject({ status: 'accessioned', title: 'Teapot', visibility: 'public' });
		expect([Number(tea.height_mm), Number(tea.width_mm)]).toEqual([120, 80]);
		expect((await object(2)).visibility).toBe('private');
		const [field] = await sql<{ code: string }>('SELECT code FROM user_field WHERE name = $1 AND active', [`Barcode ${tag}`]);
		const [idField] = await sql<{ code: string }>(`SELECT code FROM user_field WHERE name = 'eHive record id' AND active`);
		expect((tea.user_fields as Record<string, string>)[field.code]).toBe('B-1');
		expect((tea.user_fields as Record<string, string>)[idField.code]).toBe(`${tag}1`);
		expect(await sql('SELECT title FROM story WHERE object_id = $1 AND active', [tea.id])).toEqual([{ title: 'Significance' }]);
		expect(await sql('SELECT amount::float AS amount FROM valuation WHERE object_id = $1 AND active', [tea.id])).toEqual([{ amount: 100 }]);
	});

	it('updates the same objects on a second run, without adding stories or valuations twice', async () => {
		await sql(`UPDATE object SET visibility = 'private' WHERE accession_number = $1`, [acc(1)]);
		const { check } = await importBatch(report('Teapot, brown'));
		expect(check.counts).toMatchObject({ add: 0, update: 1 });
		expect(check.matched).toBe(2);
		const tea = await object(1);
		expect(tea.title).toBe('Teapot, brown');
		expect(tea.visibility).toBe('private');
		expect(await sql('SELECT count(*)::int AS n FROM story WHERE object_id = $1 AND active', [tea.id])).toEqual([{ n: 1 }]);
		expect(await sql('SELECT count(*)::int AS n FROM valuation WHERE object_id = $1 AND active', [tea.id])).toEqual([{ n: 1 }]);
	});

	it('only fills empty fields when asked', async () => {
		const { check } = await importBatch(report('Teapot, renamed in eHive'), { rerun: 'fill' });
		expect(check.counts.update).toBe(0);
		expect((await object(1)).title).toBe('Teapot, brown');
	});

	it('adds images from a zip once, with the record rights, and can take them off', async () => {
		const sharp = (await import('sharp')).default;
		const yazl = await import('yazl');
		const jpg = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#a33' } }).jpeg().toBuffer();
		const zip = new yazl.ZipFile();
		zip.addBuffer(jpg, `${acc(1)}.jpg`);
		zip.addBuffer(jpg, 'unknown.jpg');
		zip.end();
		const chunks: Buffer[] = [];
		for await (const c of zip.outputStream) chunks.push(c as Buffer);
		const [{ id }] = await sql<{ id: number }>(`SELECT id FROM import_batch WHERE mode = 'ehive' AND created_by = $1 ORDER BY id LIMIT 1`, [userId]);
		const file = new File([new Uint8Array(Buffer.concat(chunks))], 'images.zip', { type: 'application/zip' });
		await eh.startEhiveImages(id, file, userId);
		const images = async () => {
			for (let i = 0; i < 100; i++) {
				const [b] = await sql<{ mapping: { images: { status: string; added: number; unmatched: string[]; mediaIds: number[] } } }>('SELECT mapping FROM import_batch WHERE id = $1', [id]);
				if (b.mapping.images.status !== 'running') return b.mapping.images;
				await new Promise((r) => setTimeout(r, 100));
			}
			throw new Error('images did not finish');
		};
		const first = await images();
		expect(first).toMatchObject({ status: 'done', added: 1, unmatched: ['unknown.jpg'] });
		const [media] = await sql<{ label: string; is_primary: boolean }>('SELECT r.label, m.is_primary FROM media m JOIN rights r ON r.id = m.rights_id WHERE m.id = $1', [first.mediaIds[0]]);
		expect(media).toEqual({ label: 'Creative Commons Attribution 4.0', is_primary: true });
		await eh.startEhiveImages(id, file, userId);
		expect((await images()).added).toBe(0);
		expect(await eh.undoEhiveImages(id, userId)).toBe(1);
		expect(await sql('SELECT active FROM media WHERE id = $1', [first.mediaIds[0]])).toEqual([{ active: false }]);
	});

	it('undoes the first import: added objects are marked Deleted', async () => {
		const [{ id }] = await sql<{ id: number }>(`SELECT id FROM import_batch WHERE mode = 'ehive' AND created_by = $1 ORDER BY id LIMIT 1`, [userId]);
		await imp.undoImport(id, userId);
		const rows = await sql<{ status: string }>(`SELECT status FROM object WHERE user_fields ->> (SELECT code FROM user_field WHERE name = 'eHive record id') LIKE $1`, [`${tag}%`]);
		expect(rows.map((r) => r.status)).toEqual(['deleted', 'deleted']);
	});
});
