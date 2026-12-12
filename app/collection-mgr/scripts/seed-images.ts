/**
 * cml-seed-images: give every sample object a picture, for demonstrations and testing.
 *
 *   docker exec collection-mgr cml-seed-images            (then: docker compose restart)
 *   npm run seed:images -w collection-mgr                  (development)
 *   cml-seed-images --drawn-only                           (no downloads; draw them all)
 *
 * Logic: finds the sample objects loaded by cml-seed (entry note "Sample data (HHG-001)") and by
 * the Sci-Fi JSON file ("Sci-Fi sample data (SF-0001)") that have no media yet. For each, it uses
 * the openly licensed picture listed for that ref in seed/sample-images.json (public domain or
 * Creative Commons, downloaded from Wikimedia Commons, with the licence and credit put on the media
 * record), and otherwise draws an original picture with src/lib/sample-image.ts. Files are stored
 * the same way as uploads (media.ts) and marked as waiting for their sizes, which the app makes in
 * the background after its next start. Running it again only fills objects still without media.
 *
 * Not for real collections: it touches sample objects only. See seed/README.md.
 */
import { createClient } from '@cml/db';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { parseCsv } from '../src/lib/csv.ts';
import { sampleImageSvg, sampleKind } from '../src/lib/sample-image.ts';

interface CommonsImage {
	url: string;
	page: string;
	title: string;
	licence: string;
	licenceUrl?: string | null;
	artist?: string | null;
}

const here = dirname(fileURLToPath(import.meta.url));
const seedDir = join(here, '..', 'seed');
const drawnOnly = process.argv.includes('--drawn-only');
const mediaDir = process.env.MEDIA_DIR || '/data/media';
const url = process.env.DATABASE_URL || 'postgres://cml_app@localhost/collection?host=/run/postgresql';
const sql = createClient(url, 1);
const UA = 'collection-manager-lite-sample-images/1.0 (open source sample data loader)';

// --- What each sample object is: theme (franchise) and kind, from the sample files.
const info = new Map<string, { theme: string; kind: string }>();
const sciFiFile = join(seedDir, 'sci-fi', 'sci-fi-objects.json');
if (existsSync(sciFiFile)) {
	const { objects } = JSON.parse(readFileSync(sciFiFile, 'utf8')) as { objects: { title: string; tags: string[]; entry?: { note?: string } }[] };
	for (const o of objects) {
		const ref = /\((SF-\d+)\)/.exec(o.entry?.note ?? '')?.[1];
		const franchise = /\(([^()]+)\)\s*$/.exec(o.title)?.[1];
		if (ref) info.set(ref, { theme: franchise ?? titleCase(o.tags[1] ?? 'Science fiction'), kind: o.tags[2] ?? '' });
	}
}
const hhgFile = join(seedDir, 'hitchhiker', 'objects.csv');
if (existsSync(hhgFile)) {
	for (const r of parseCsv(readFileSync(hhgFile, 'utf8'))) info.set(r.ref, { theme: "Hitchhiker's Guide", kind: r.object_type });
}
const manifestFile = join(seedDir, 'sample-images.json');
const commons = new Map<string, CommonsImage>();
if (!drawnOnly && existsSync(manifestFile)) {
	const m = JSON.parse(readFileSync(manifestFile, 'utf8')) as { files: Record<string, CommonsImage>; refs: Record<string, string> };
	for (const [ref, key] of Object.entries(m.refs)) if (m.files[key]) commons.set(ref, m.files[key]);
}

function titleCase(s: string) {
	return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Openly licensed photo for this ref, as a JPEG, or null when it cannot be fetched. */
async function download(c: CommonsImage): Promise<Buffer | null> {
	for (let attempt = 0; attempt < 3; attempt++) {
		try {
			const res = await fetch(c.url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) });
			if (res.status === 429) {
				await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
				continue;
			}
			if (!res.ok) return null;
			// Re-encode as JPEG, which also drops any metadata the file carried.
			return await sharp(Buffer.from(await res.arrayBuffer())).rotate().jpeg({ quality: 85 }).toBuffer();
		} catch {
			await new Promise((r) => setTimeout(r, 2000));
		}
	}
	return null;
}

/** The rights statement for a Commons licence, added when the list does not have it yet. */
const rightsCache = new Map<string, number>();
async function rightsFor(licence: string, licenceUrl?: string | null): Promise<number> {
	const code = /public domain|^pd/i.test(licence) ? 'PDM 1.0' : /cc0/i.test(licence) ? 'CC0 1.0' : licence.replace(/^cc[- ]/i, 'CC ').toUpperCase().replace(/^CC BY/, 'CC BY');
	if (rightsCache.has(code)) return rightsCache.get(code)!;
	let [row] = await sql`SELECT id FROM rights WHERE upper(licence_code) = ${code.toUpperCase()} AND active ORDER BY sort_order LIMIT 1`;
	if (!row) {
		const v = /(\d\.\d)/.exec(code)?.[1] ?? '';
		const label = `Creative Commons Attribution${code.includes('SA') ? '-ShareAlike' : ''} ${v}`.trim();
		[row] = await sql`INSERT INTO rights (label, licence_code, url, sort_order) VALUES (${label}, ${code}, ${licenceUrl ?? null}, 100) RETURNING id`;
	}
	rightsCache.set(code, row.id);
	return row.id;
}

async function store(bytes: Buffer): Promise<{ rel: string; checksum: string }> {
	const checksum = createHash('sha256').update(bytes).digest('hex');
	const rel = join('originals', checksum.slice(0, 2), checksum.slice(2, 4), `${checksum}.jpg`);
	const abs = join(mediaDir, rel);
	await mkdir(dirname(abs), { recursive: true });
	if (!(await stat(abs).then(() => true).catch(() => false))) {
		await writeFile(abs + '.part', bytes);
		await rename(abs + '.part', abs);
	}
	return { rel, checksum };
}

try {
	const objects = await sql`
		SELECT o.id, o.title, o.visibility, o.restricted_reason_id, o.entry_note
		FROM object o
		WHERE (o.entry_note LIKE 'Sample data (%' OR o.entry_note LIKE '%Sci-Fi sample data (SF-%')
			AND o.status NOT IN ('deleted')
			AND NOT EXISTS (SELECT 1 FROM media m WHERE m.object_id = o.id AND m.active)
		ORDER BY o.id`;
	if (!objects.length) {
		console.log('Every sample object already has media. Nothing to do.');
		process.exit(0);
	}
	const [cc0] = await sql`SELECT id FROM rights WHERE licence_code = 'CC0 1.0' AND active LIMIT 1`;
	let photos = 0;
	let drawn = 0;
	for (const [i, o] of objects.entries()) {
		const ref = /\(((?:SF|HHG)-\d+|[A-Z]+-\d+)\)/.exec(o.entry_note ?? '')?.[1] ?? '';
		const about = info.get(ref) ?? { theme: 'Sample data', kind: '' };
		const c = commons.get(ref);
		// A short pause between downloads keeps within Wikimedia's limits for automated clients.
		let bytes = c ? await download(c) : null;
		if (c) await new Promise((r) => setTimeout(r, 300));
		let caption: string;
		let rightsId: number | null;
		let filename: string;
		if (bytes && c) {
			caption = `Openly licensed stand in image: ${c.title.replace(/^File:/, '')}${c.artist ? `, by ${c.artist}` : ''}, ${c.licence}, from Wikimedia Commons (${c.page}).`;
			rightsId = await rightsFor(c.licence, c.licenceUrl);
			filename = c.title.replace(/^File:/, '').replace(/\.[a-z]+$/i, '') + '.jpg';
			photos++;
		} else {
			const svg = sampleImageSvg({ title: o.title, theme: about.theme, kind: sampleKind(about.kind) });
			bytes = await sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer();
			caption = 'Sample image drawn for the demonstration data. It is not a photograph of this object.';
			rightsId = cc0?.id ?? null;
			filename = `${ref || o.id}-sample.jpg`;
			drawn++;
		}
		const { rel, checksum } = await store(bytes);
		const meta = await sharp(bytes).metadata();
		const [row] = await sql`
			INSERT INTO media (object_id, kind, original_path, original_filename, mime, size, checksum, width, height,
				is_primary, sort_order, caption, alt_text, visibility, restricted_reason_id, rights_id, derivative_status)
			VALUES (${o.id}, 'image', ${rel}, ${filename.slice(0, 255)}, 'image/jpeg', ${bytes.length}, ${checksum}, ${meta.width ?? null},
				${meta.height ?? null}, true, 10, ${caption}, ${o.title}, ${o.visibility}, ${o.visibility === 'restricted' ? o.restricted_reason_id : null},
				${rightsId}, 'pending')
			RETURNING id`;
		await sql`INSERT INTO audit_log (table_name, record_id, action, note) VALUES ('media', ${String(row.id)}, 'create', 'Sample image')`;
		if ((i + 1) % 100 === 0) console.log(`${i + 1} of ${objects.length}`);
	}
	console.log(`Added ${photos} openly licensed photos and ${drawn} drawn sample images to ${objects.length} sample objects.`);
	console.log('Restart the container (docker compose restart) so the app makes their thumbnail and display sizes.');
} catch (err) {
	console.error((err as Error).message);
	process.exitCode = 1;
} finally {
	await sql.end();
}
