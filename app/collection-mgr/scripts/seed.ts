/**
 * cml-seed: load sample data (locations and objects) from a folder of CSV
 * files, for testing and demonstrations. Not the CSV import feature (that
 * arrives in Phase 2), but it follows the same location rule: objects refer
 * to locations by code, and if any code is unknown nothing is loaded.
 *
 *   docker exec -it collection-mgr cml-seed hitchhiker
 *   npm run seed -w collection-mgr -- hitchhiker          (development)
 *
 * The folder holds:
 *   locations.csv  code,name,kind,parent_code,public_display,notes
 *                  Matched by code, then by name (so existing locations just
 *                  get their code set); missing ones are added. This is the
 *                  only place sample data adds locations.
 *   objects.csv    one row per object (see seed/README.md for the columns)
 *
 * Running it twice is safe: rows already loaded (same ref) are skipped.
 */
import { createClient } from '@cml/db';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { accessionSortKey, formatSequenceNumber, normaliseLocationCode, validLocationCode } from '../src/lib/numbering.ts';

const here = dirname(fileURLToPath(import.meta.url));
const name = process.argv[2];
if (!name) {
	console.log('Usage: cml-seed <folder>    for example: cml-seed hitchhiker');
	process.exit(1);
}
const folder = isAbsolute(name) ? name : join(here, '..', 'seed', name);
if (!existsSync(join(folder, 'objects.csv'))) {
	console.error(`No objects.csv in ${folder}`);
	process.exit(1);
}

/** Small CSV reader (quotes, doubled quotes, commas and new lines inside quotes). */
function parseCsv(text: string): Record<string, string>[] {
	const rows: string[][] = [];
	let row: string[] = [];
	let cell = '';
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quoted) {
			if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
			else if (c === '"') quoted = false;
			else cell += c;
		} else if (c === '"') quoted = true;
		else if (c === ',') row.push(cell), (cell = '');
		else if (c === '\n' || c === '\r') {
			if (c === '\r' && text[i + 1] === '\n') i++;
			row.push(cell);
			if (row.some((x) => x !== '')) rows.push(row);
			row = [];
			cell = '';
		} else cell += c;
	}
	if (cell || row.length) row.push(cell), rows.push(row);
	const [head, ...body] = rows;
	return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

const read = (f: string) => (existsSync(join(folder, f)) ? parseCsv(readFileSync(join(folder, f), 'utf8').replace(/^﻿/, '')) : []);
const locRows = read('locations.csv');
const objRows = read('objects.csv');

const url = process.env.DATABASE_URL || 'postgres://cml_app@localhost/collection?host=/run/postgresql';
const sql = createClient(url, 1);
const marker = (ref: string) => `Sample data (${ref})`;
const num = (v: string) => (v === '' ? null : Number(v));
const KINDS = new Set(['site', 'building', 'room', 'display', 'storage', 'unit']);
const STATUSES = new Set(['received', 'under_review', 'accessioned']);

try {
	await sql.begin(async (tx) => {
		// --- Locations -------------------------------------------------------
		for (const l of locRows) {
			const problem = validLocationCode(l.code);
			if (problem) throw new Error(`locations.csv: ${l.code || '(blank)'}: ${problem}`);
		}
		const locId = new Map<string, number>();
		for (const l of locRows) {
			const code = normaliseLocationCode(l.code);
			const kind = KINDS.has(l.kind) ? l.kind : 'room';
			const parentId = l.parent_code ? locId.get(normaliseLocationCode(l.parent_code)) : null;
			if (l.parent_code && !parentId) throw new Error(`locations.csv: ${code}: parent ${l.parent_code} must be listed above it.`);
			const [byCode] = await tx`SELECT id FROM location WHERE upper(code) = ${code}`;
			const [byName] = byCode ? [] : await tx`SELECT id FROM location WHERE lower(name) = lower(${l.name}) AND active ORDER BY id LIMIT 1`;
			const found = byCode ?? byName;
			if (found) {
				await tx`UPDATE location SET code = ${code}, kind = ${kind}, parent_id = ${parentId ?? null}, is_public_display = ${l.public_display === 'yes'} WHERE id = ${found.id}`;
				locId.set(code, found.id);
			} else {
				const [row] = await tx`INSERT INTO location (code, name, kind, parent_id, is_public_display, description, sort_order)
					VALUES (${code}, ${l.name}, ${kind}, ${parentId ?? null}, ${l.public_display === 'yes'}, ${l.notes || null}, ${(locId.size + 1) * 10}) RETURNING id`;
				locId.set(code, row.id);
				await tx`INSERT INTO audit_log (table_name, record_id, action, note) VALUES ('location', ${String(row.id)}, 'create', 'Sample data')`;
			}
		}
		const allLocs = await tx`SELECT id, upper(code) AS code FROM location WHERE active`;
		for (const l of allLocs) locId.set(l.code, l.id);

		// --- Check every object row before loading anything ------------------
		const problems: string[] = [];
		for (const r of objRows) {
			if (!r.ref) problems.push('A row has no ref.');
			if (!r.title) problems.push(`${r.ref}: no title`);
			if (!STATUSES.has(r.status)) problems.push(`${r.ref}: status must be received, under_review or accessioned`);
			if (r.status === 'accessioned' && !r.accession_number) problems.push(`${r.ref}: accessioned rows need an accession number`);
			if (!locId.has(normaliseLocationCode(r.location_code))) problems.push(`${r.ref}: unknown location code "${r.location_code}"`);
			if (r.part_of_ref && !objRows.some((x) => x.ref === r.part_of_ref)) problems.push(`${r.ref}: part_of_ref ${r.part_of_ref} is not in the file`);
		}
		if (problems.length) throw new Error(`Nothing was loaded. Fix these rows first:\n  - ${problems.join('\n  - ')}`);

		// --- Pick lists, parties and groups (matched by name, added if missing)
		const lookupCache = new Map<string, number>();
		async function lookup(list: string, label: string): Promise<number | null> {
			if (!label) return null;
			const key = `${list}:${label.toLowerCase()}`;
			if (lookupCache.has(key)) return lookupCache.get(key)!;
			let [row] = await tx`SELECT id FROM lookup WHERE list = ${list} AND lower(label) = lower(${label})`;
			if (!row) [row] = await tx`INSERT INTO lookup (list, label, sort_order) VALUES (${list}, ${label}, 500) RETURNING id`;
			lookupCache.set(key, row.id);
			return row.id;
		}
		async function party(label: string): Promise<number | null> {
			if (!label) return null;
			let [row] = await tx`SELECT id FROM party WHERE lower(name) = lower(${label}) AND active LIMIT 1`;
			if (!row) [row] = await tx`INSERT INTO party (name, kind, notes) VALUES (${label}, 'unknown', 'Sample data') RETURNING id`;
			return row.id;
		}
		async function group(label: string): Promise<number | null> {
			if (!label) return null;
			let [row] = await tx`SELECT id FROM collection_group WHERE lower(name) = lower(${label}) LIMIT 1`;
			if (!row) [row] = await tx`INSERT INTO collection_group (name, description) VALUES (${label}, 'Sample data') RETURNING id`;
			return row.id;
		}

		const [numbering] = await tx`SELECT value FROM setting WHERE key = 'numbering'`;
		const prefix = numbering?.value?.objectPrefix ?? 'OBJ-';
		const digits = numbering?.value?.objectDigits ?? 6;
		const rPrefix = numbering?.value?.receiptPrefix ?? 'R-';
		const rDigits = numbering?.value?.receiptDigits ?? 6;

		// Custom field labels, only where an Admin has not set them already.
		const [cf] = await tx`SELECT value FROM setting WHERE key = 'customFields'`;
		const fields = cf?.value ?? {};
		const want: Record<string, string> = { text1: 'Fandom era', text2: 'Made by (fan)', date1: 'Last exhibited' };
		let changed = false;
		for (const [k, label] of Object.entries(want)) {
			if (!fields[k]?.label) (fields[k] = { label, hint: '', showOnWebsite: k === 'text1' }), (changed = true);
		}
		if (changed) await tx`INSERT INTO setting (key, value) VALUES ('customFields', ${tx.json(fields)}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;

		// --- Objects ---------------------------------------------------------
		const idByRef = new Map<string, number>();
		const receipts = new Map<string, string>();
		let added = 0;
		let skipped = 0;
		for (const r of objRows) {
			const [existing] = await tx`SELECT id FROM object WHERE entry_note = ${marker(r.ref)}`;
			if (existing) {
				idByRef.set(r.ref, existing.id);
				skipped++;
				continue;
			}
			// One receipt per arrival (same person and date).
			const rk = `${r.entry_from}|${r.entry_date}`;
			if (!receipts.has(rk)) {
				const [{ n }] = await tx`SELECT nextval('receipt_number_seq')::int AS n`;
				receipts.set(rk, formatSequenceNumber(rPrefix, rDigits, n));
			}
			let objectNumber = '';
			for (;;) {
				const [{ n }] = await tx`SELECT nextval('object_number_seq')::int AS n`;
				objectNumber = formatSequenceNumber(prefix, digits, n);
				const [taken] = await tx`SELECT 1 FROM object WHERE object_number = ${objectNumber}`;
				if (!taken) break;
			}
			const locationId = locId.get(normaliseLocationCode(r.location_code))!;
			const entryPartyId = await party(r.entry_from);
			const accessioned = r.status === 'accessioned';
			const vis = ['public', 'private', 'restricted'].includes(r.visibility) ? r.visibility : 'private';
			const [row] = await tx`INSERT INTO object ${tx({
				object_number: objectNumber,
				accession_number: accessioned ? r.accession_number : null,
				accession_sort_key: accessioned ? accessionSortKey(r.accession_number) : null,
				status: r.status,
				title: r.title,
				description: r.description || null,
				object_type_id: await lookup('object_type', r.object_type),
				material_ids: await Promise.all(r.materials.split(';').filter(Boolean).map((m) => lookup('material', m.trim()))),
				subject_tags: r.subject_tags.split(';').map((t) => t.trim()).filter(Boolean),
				maker: r.maker || null,
				date_made: r.date_made || null,
				date_made_from: num(r.date_made_from),
				date_made_to: num(r.date_made_to),
				height_mm: num(r.height_mm),
				width_mm: num(r.width_mm),
				depth_mm: num(r.depth_mm),
				weight_g: num(r.weight_g),
				condition_id: await lookup('condition', r.condition),
				condition_note: r.condition_note || null,
				condition_date: r.condition ? r.acquisition_date || r.entry_date || null : null,
				current_location_id: locationId,
				collection_group_id: await group(r.collection_group),
				visibility: vis,
				restricted_reason_id: vis === 'restricted' ? await lookup('restricted_reason', r.restricted_reason || 'Privacy') : null,
				credit_line: r.credit_line || null,
				receipt_number: receipts.get(rk)!,
				entry_date: r.entry_date || null,
				entry_reason_id: await lookup('entry_reason', r.entry_reason),
				entry_party_id: entryPartyId,
				entry_note: marker(r.ref),
				decision: accessioned ? 'approved' : r.decision === 'approved' || r.decision === 'declined' ? r.decision : null,
				decision_at: accessioned || r.decision ? new Date() : null,
				acquisition_method_id: await lookup('acquisition_method', r.acquisition_method),
				acquisition_party_id: accessioned ? entryPartyId : null,
				acquisition_date: r.acquisition_date || null,
				title_transferred: accessioned,
				accessioned_at: accessioned ? new Date(`${r.acquisition_date || r.entry_date}T10:00:00Z`) : null,
				custom_text_1: r.custom_text_1 || null,
				custom_text_2: r.custom_text_2 || null,
				custom_date_1: r.custom_date_1 || null
			})} RETURNING id`;
			idByRef.set(r.ref, row.id);
			await tx`INSERT INTO movement (object_id, to_location_id, reason) VALUES (${row.id}, ${locationId}, 'Sample data')`;
			await tx`INSERT INTO procedure_event (object_id, type, event_date, notes, details) VALUES (${row.id}, 'entry', ${r.entry_date || null}, 'Sample data', ${tx.json({ receiptNumber: receipts.get(rk)! })})`;
			if (r.status !== 'received') await tx`INSERT INTO procedure_event (object_id, type, notes) VALUES (${row.id}, 'review', 'Sample data')`;
			if (r.decision === 'approved' || accessioned) await tx`INSERT INTO procedure_event (object_id, type, notes) VALUES (${row.id}, 'approve', 'Sample data')`;
			if (r.decision === 'declined') await tx`INSERT INTO procedure_event (object_id, type, notes) VALUES (${row.id}, 'decline', 'Sample data')`;
			if (accessioned)
				await tx`INSERT INTO procedure_event (object_id, type, event_date, notes, details) VALUES (${row.id}, 'accession', ${r.acquisition_date || null}, 'Sample data', ${tx.json({ accessionNumber: r.accession_number })})`;
			await tx`INSERT INTO audit_log (table_name, record_id, action, note) VALUES ('object', ${String(row.id)}, 'create', 'Sample data')`;
			added++;
		}
		for (const r of objRows) {
			if (r.part_of_ref) await tx`UPDATE object SET parent_id = ${idByRef.get(r.part_of_ref)!} WHERE id = ${idByRef.get(r.ref)!}`;
		}
		console.log(`Locations: ${locRows.length} checked. Objects: ${added} added, ${skipped} already there.`);
	});
} catch (err) {
	console.error((err as Error).message);
	process.exitCode = 1;
} finally {
	await sql.end();
}
