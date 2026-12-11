/**
 * Import from eHive: an Admin uploads an eHive CSV report (Detail view), maps every column to the
 * import field layout and every eHive location to a location code, and the rows are converted to
 * version 1 objects JSON and run through the JSON import (dry run, one transaction, Undo).
 * Images follow as a separate step from a zip. Design: plans/ehive-importer-design.md.
 *
 * Logic:
 *   - Upload keeps the report's headings and rows on an import_batch with mode `ehive`, and a
 *     starting mapping on `mapping`: the last eHive import's choices where the heading is the same,
 *     otherwise the field we recognise by label or Field ID (src/lib/ehive.ts).
 *   - Saving the mapping creates any new user fields the Admin asked for (and the "eHive record
 *     id" field), so the dry run checks values against real fields. Fields are never removed by
 *     Undo; an Admin retires them in Settings, User fields.
 *   - The dry run converts the rows, finds objects already here (by eHive record id, then by
 *     accession number), applies the re-run policy, reuses story and valuation ids so a second run
 *     does not add duplicates, and plans the result with the JSON import.
 *   - Images come from a zip matched by accession number or eHive record id, added to the objects
 *     of this batch only, with each record's eHive rights type. Undo images retires what was added.
 */
import { and, eq, inArray, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseCsvRows } from '#lib/csv.ts';
import {
	BLANK_LOCATION,
	convertEhiveRows,
	DEFAULT_EHIVE_OPTIONS,
	EHIVE_ID_FIELD_NAME,
	EHIVE_TARGETS,
	locationValues,
	onlyFillEmpty,
	recogniseColumn,
	suggestTarget,
	validTarget,
	type EhiveOptions,
	type EhiveTarget
} from '#lib/ehive.ts';
import { zipImageType } from '#lib/import-fields.ts';
import { audit } from './audit';
import { db, schema } from './db';
import { config } from './env';
import { applyPlan, changedCount, MAX_JSON_OBJECTS, planFile, type UndoRecord } from './import-json';
import { ImportRuleError, readZipEntries, zipEntries } from './import';
import { MediaRuleError, uploadMedia } from './media';
import { loadLookups, objectRecords } from './object-json';
import { getSettings } from './settings';
import { addUserField, allUserFields, UserFieldRuleError } from './user-fields';

const ib = schema.importBatch;
const o = schema.object;

/** Largest eHive report accepted, in MB. */
export const MAX_EHIVE_MB = 50;

/** Result of the images step, kept on the batch's mapping. */
export interface EhiveImages {
	status: 'running' | 'done' | 'undone';
	filename: string;
	at: string;
	added: number;
	objects: number;
	unmatched: string[];
	failed: string[];
	mediaIds: number[];
}

/** Everything the Admin chose for an eHive batch (kept on import_batch.mapping). */
export interface EhiveConfig {
	columns: Record<string, EhiveTarget>;
	locations: Record<string, string>;
	options: EhiveOptions;
	/** True once the Admin has saved the mapping (the dry run needs it). */
	saved: boolean;
	ehiveIdCode: string | null;
	/** Rights statement label for each imported record's images, by accession number or eHive id. */
	rights?: Record<string, string>;
	images?: EhiveImages;
}

interface StoredRows {
	headers: string[];
	rows: Record<string, string>[];
}

type Batch = typeof ib.$inferSelect;

/** The eHive configuration of a batch, with defaults filled in. */
export function ehiveConfig(batch: Pick<Batch, 'mapping'>): EhiveConfig {
	const m = (batch.mapping ?? {}) as Partial<EhiveConfig>;
	return { columns: m.columns ?? {}, locations: m.locations ?? {}, options: { ...DEFAULT_EHIVE_OPTIONS, ...(m.options ?? {}) }, saved: !!m.saved, ehiveIdCode: m.ehiveIdCode ?? null, rights: m.rights, images: m.images };
}

const stored = (batch: Pick<Batch, 'rows'>) => (batch.rows ?? { headers: [], rows: [] }) as StoredRows;

/** Decode an uploaded report: UTF-8, or Windows-1252 when the bytes are not valid UTF-8. */
function decode(bytes: Uint8Array): string {
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '');
	} catch {
		return new TextDecoder('windows-1252').decode(bytes);
	}
}

/** The last saved eHive mapping, offered again so a re-run needs no new choices. */
async function previousConfig(): Promise<EhiveConfig | null> {
	const rows = await db()
		.select({ mapping: ib.mapping })
		.from(ib)
		.where(and(eq(ib.mode, 'ehive'), sql`(${ib.mapping} ->> 'saved')::boolean IS TRUE`))
		.orderBy(sql`${ib.id} DESC`)
		.limit(1);
	return rows[0] ? ehiveConfig(rows[0]) : null;
}

/** Active locations, for the Locations step. */
export async function locationChoices() {
	return db()
		.select({ id: schema.location.id, code: schema.location.code, name: schema.location.name })
		.from(schema.location)
		.where(eq(schema.location.active, true))
		.orderBy(schema.location.code);
}

/** Upload an eHive CSV report as a new batch, with a starting mapping. */
export async function createEhiveBatch(file: File, userId: string): Promise<number> {
	if (!file || file.size === 0) throw new ImportRuleError('Choose the CSV report you downloaded from eHive.');
	if (file.size > MAX_EHIVE_MB * 1024 * 1024) throw new ImportRuleError(`The file is larger than ${MAX_EHIVE_MB} MB. In eHive, search for part of the collection and make a report for each part.`);
	if (/\.(xlsx?|xml|pdf)$/i.test(file.name)) throw new ImportRuleError('Choose a CSV report. In eHive, make the report again with the report type CSV and the Detail view.');
	const all = parseCsvRows(decode(new Uint8Array(await file.arrayBuffer())));
	if (all.length < 2) throw new ImportRuleError('The file needs a heading row and at least one record.');
	// Two columns with the same heading are kept apart by a number.
	const seen = new Map<string, number>();
	const headers = all[0].map((h, i) => {
		const base = h.trim() || `Column ${i + 1}`;
		const n = (seen.get(base) ?? 0) + 1;
		seen.set(base, n);
		return n === 1 ? base : `${base} (${n})`;
	});
	const body = all.slice(1).filter((r) => r.some((c) => c.trim()));
	if (body.length > MAX_JSON_OBJECTS) throw new ImportRuleError(`The report has ${body.length} records. Import at most ${MAX_JSON_OBJECTS} at a time: in eHive, search for part of the collection and make a report for each part.`);
	const rows = body.map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? '').trim()])));
	if (!headers.some((h) => recogniseColumn(h))) throw new ImportRuleError('No column in this file looks like an eHive field. Make the report in eHive as CSV, Detail view, and upload that file.');

	const prev = await previousConfig();
	const ufCodes = new Set((await allUserFields('object')).filter((f) => f.active).map((f) => f.code));
	const columns: Record<string, EhiveTarget> = {};
	for (const h of headers) {
		const was = prev?.columns[h];
		const stillValid = was && validTarget(was) && (!was.startsWith('uf:') || ufCodes.has(was.slice(3)));
		columns[h] = stillValid ? was : suggestTarget(h, rows.map((r) => r[h]));
	}
	const config: EhiveConfig = { columns, locations: {}, options: prev?.options ?? DEFAULT_EHIVE_OPTIONS, saved: false, ehiveIdCode: null };
	config.locations = await defaultLocations(rows, columns, prev?.locations ?? {});
	const [row] = await db()
		.insert(ib)
		.values({ filename: file.name.slice(0, 200), mode: 'ehive', rowCount: rows.length, mapping: config, rows: { headers, rows } satisfies StoredRows, createdBy: userId })
		.returning({ id: ib.id });
	await audit({ userId, table: 'import_batch', recordId: row.id, action: 'create', note: `${file.name}, ${rows.length} records (eHive)` });
	return row.id;
}

/** Location codes for each eHive location value: the last choice, else a code or name that matches, else blank goes to Intake. */
async function defaultLocations(rows: Record<string, string>[], columns: Record<string, EhiveTarget>, prev: Record<string, string>) {
	const header = Object.entries(columns).find(([, t]) => t === 'location')?.[0] ?? null;
	const locs = await locationChoices();
	const { records } = await getSettings('records');
	const intake = locs.find((l) => l.id === records.intakeLocationId)?.code ?? '';
	const byCode = new Map(locs.map((l) => [l.code.toLowerCase(), l.code]));
	const byName = new Map(locs.map((l) => [l.name.toLowerCase(), l.code]));
	const out: Record<string, string> = {};
	for (const { value } of locationValues(rows, header)) {
		const k = value.toLowerCase();
		if (prev[value] && byCode.has(prev[value].toLowerCase())) out[value] = byCode.get(prev[value].toLowerCase())!;
		else if (value === BLANK_LOCATION) out[value] = intake;
		else out[value] = byCode.get(k) ?? byName.get(k) ?? byName.get(k.split(/[>/,]/).pop()!.trim()) ?? '';
	}
	return out;
}

/** What the mapping page shows: every column with samples, the targets, location values and options. */
export async function ehiveMappingView(batch: Batch) {
	const cfg = ehiveConfig(batch);
	const { headers, rows } = stored(batch);
	const fields = (await allUserFields('object')).filter((f) => f.active);
	const locHeader = Object.entries(cfg.columns).find(([, t]) => t === 'location')?.[0] ?? null;
	const [locations, reasons] = await Promise.all([
		locationChoices(),
		db()
			.select({ label: schema.lookup.label })
			.from(schema.lookup)
			.where(and(eq(schema.lookup.list, 'restricted_reason'), eq(schema.lookup.active, true)))
			.orderBy(schema.lookup.sortOrder)
	]);
	return {
		config: cfg,
		columns: headers.map((h) => {
			const values = rows.map((r) => r[h]).filter(Boolean);
			const known = recogniseColumn(h);
			return { header: h, known: known?.label ?? null, filled: values.length, samples: [...new Set(values)].slice(0, 3).map((v) => (v.length > 120 ? `${v.slice(0, 117)}...` : v)) };
		}),
		targets: EHIVE_TARGETS,
		userFields: fields.map((f) => ({ code: f.code, name: f.name, dataType: f.dataType, restricted: f.restricted })),
		locationValues: locationValues(rows, locHeader),
		locations,
		reasons: reasons.map((r) => r.label)
	};
}

/**
 * Save the Admin's choices. New user fields are created now, named after their eHive column, so
 * the dry run checks values against them; a field with that name already on objects is reused.
 */
export async function saveEhiveMapping(id: number, input: { columns: Record<string, string>; locations: Record<string, string>; options: Partial<EhiveOptions> }, userId: string) {
	const [batch] = await db().select().from(ib).where(eq(ib.id, id));
	if (!batch || batch.mode !== 'ehive' || batch.status !== 'checked') throw new ImportRuleError('This import can no longer be changed.');
	const cfg = ehiveConfig(batch);
	const { headers } = stored(batch);
	const fields = (await allUserFields('object')).filter((f) => f.active);
	const columns: Record<string, EhiveTarget> = {};
	const used = new Map<string, string>();
	for (const h of headers) {
		const t = input.columns[h] ?? cfg.columns[h] ?? 'skip';
		if (!validTarget(t)) throw new ImportRuleError(`Choose where the column ${h} goes.`);
		if (t.startsWith('uf:') && !fields.some((f) => f.code === t.slice(3))) throw new ImportRuleError(`The user field chosen for ${h} no longer exists. Choose it again.`);
		const info = EHIVE_TARGETS.find((x) => x.id === t);
		if (info?.single) {
			if (used.has(t)) throw new ImportRuleError(`${used.get(t)} and ${h} both go to ${info.label}. Choose one column for it.`);
			used.set(t, h);
		}
		columns[h] = t;
	}
	if (!Object.values(columns).includes('accessionNumber')) throw new ImportRuleError('Choose the column that holds the eHive object number (Accession number), so records can be matched on later imports.');

	// Create the fields the Admin asked for.
	const created: string[] = [];
	for (const [h, t] of Object.entries(columns)) {
		if (!t.startsWith('new:')) continue;
		const name = h.replace(/\s+/g, ' ').trim().slice(0, 60);
		const existing = fields.find((f) => f.recordType === 'object' && f.name.toLowerCase() === name.toLowerCase());
		if (existing) {
			columns[h] = `uf:${existing.code}`;
			continue;
		}
		try {
			const code = await addUserField(
				{ recordType: 'object', section: 'more', name, description: `From eHive (${h}).`, dataType: t.slice(4), choices: [], required: false, showOnWebsite: false, showInApi: false, restricted: false },
				userId
			);
			fields.push({ code, name, recordType: 'object', active: true } as (typeof fields)[number]);
			columns[h] = `uf:${code}`;
			created.push(name);
		} catch (e) {
			if (e instanceof UserFieldRuleError) throw new ImportRuleError(`The new user field for ${h} could not be made: ${e.message}`);
			throw e;
		}
	}
	let ehiveIdCode: string | null = null;
	if (Object.values(columns).includes('ehiveId')) {
		const existing = fields.find((f) => f.recordType === 'object' && f.name.toLowerCase() === EHIVE_ID_FIELD_NAME.toLowerCase());
		ehiveIdCode =
			existing?.code ??
			(await addUserField(
				{ recordType: 'object', section: 'more', name: EHIVE_ID_FIELD_NAME, description: 'The record id in eHive, so later eHive imports find this object again.', dataType: 'text', choices: [], required: false, showOnWebsite: false, showInApi: false, restricted: false },
				userId
			));
		if (!existing) created.push(EHIVE_ID_FIELD_NAME);
	}

	const locCodes = new Map((await locationChoices()).map((l) => [l.code.toLowerCase(), l.code]));
	const locations: Record<string, string> = {};
	for (const [v, code] of Object.entries({ ...cfg.locations, ...input.locations })) {
		const c = locCodes.get(String(code ?? '').toLowerCase());
		locations[v] = c ?? '';
	}
	const o2 = { ...cfg.options, ...input.options };
	const options: EhiveOptions = {
		delimiter: ['pipe', 'newline', 'comma', 'br'].includes(o2.delimiter) ? o2.delimiter : 'pipe',
		visibility: ['match', 'private', 'public'].includes(o2.visibility) ? o2.visibility : 'match',
		restrictedReason: String(o2.restrictedReason ?? '').slice(0, 100),
		deaccessioned: o2.deaccessioned === 'include' ? 'include' : 'skip',
		rerun: o2.rerun === 'fill' ? 'fill' : 'ehive'
	};
	// Location values change when the location column changes, so start them again from the defaults.
	const locHeaderWas = Object.entries(cfg.columns).find(([, t]) => t === 'location')?.[0];
	const locHeaderNow = Object.entries(columns).find(([, t]) => t === 'location')?.[0];
	const finalLocations = locHeaderWas === locHeaderNow ? locations : await defaultLocations(stored(batch).rows, columns, locations);
	await db()
		.update(ib)
		.set({ mapping: { ...cfg, columns, locations: finalLocations, options, saved: true, ehiveIdCode } satisfies EhiveConfig })
		.where(eq(ib.id, id));
	await audit({ userId, table: 'import_batch', recordId: id, action: 'update', note: `eHive mapping saved${created.length ? `; new user fields: ${created.join(', ')}` : ''}` });
	return created;
}

/** Convert the batch's rows and fit them to the collection as it is now (matches, re-run policy, ids). */
async function buildObjects(batch: Batch) {
	const cfg = ehiveConfig(batch);
	const { rows } = stored(batch);
	const fields = await allUserFields('object');
	const conv = convertEhiveRows(rows, cfg.columns, cfg.locations, cfg.options, { userFieldTypes: new Map(fields.map((f) => [f.code, f.dataType])), ehiveIdCode: cfg.ehiveIdCode });

	// Objects already here: by eHive record id first, then accession number (the JSON import matches those itself).
	const byEhiveId = new Map<string, { id: number; number: string }>();
	const ids = conv.rows.map((r) => r.ehiveId).filter((x): x is string => !!x);
	if (cfg.ehiveIdCode && ids.length) {
		const found = await db()
			.select({ id: o.id, number: o.objectNumber, v: sql<string>`${o.userFields} ->> ${cfg.ehiveIdCode}` })
			.from(o)
			.where(and(inArray(sql`${o.userFields} ->> ${cfg.ehiveIdCode}`, ids), sql`${o.status} <> 'deleted'`));
		for (const f of found) byEhiveId.set(f.v, { id: f.id, number: f.number });
	}
	const accessions = conv.rows.map((r) => r.accession?.toLowerCase()).filter((x): x is string => !!x);
	const byAccession = new Map<string, { id: number; number: string }>();
	if (accessions.length) {
		const found = await db()
			.select({ id: o.id, number: o.objectNumber, a: o.accessionNumber })
			.from(o)
			.where(inArray(sql`lower(${o.accessionNumber})`, accessions));
		for (const f of found) byAccession.set(f.a!.toLowerCase(), { id: f.id, number: f.number });
	}
	const matchOf = (r: (typeof conv.rows)[number]) => (r.ehiveId ? byEhiveId.get(r.ehiveId) : undefined) ?? (r.accession ? byAccession.get(r.accession.toLowerCase()) : undefined);
	const matchedIds = [...new Set(conv.rows.map(matchOf).filter((m): m is { id: number; number: string } => !!m).map((m) => m.id))];
	const current = new Map<number, Record<string, unknown>>();
	if (matchedIds.length) {
		const L = await loadLookups('admin');
		for (const rec of await objectRecords(matchedIds, L)) {
			const m = [...byEhiveId.values(), ...byAccession.values()].find((x) => x.number === rec.number);
			if (m) current.set(m.id, rec);
		}
	}

	const objects: Record<string, unknown>[] = [];
	const rowOf: number[] = [];
	const unmapped = new Map<string, number>();
	for (const r of conv.rows) {
		const m = matchOf(r);
		let obj = { ...r.object };
		if (m) {
			obj.number = m.number;
			delete obj.accessionNumber;
			const cur = current.get(m.id);
			if (cur) {
				// Stories and valuations already here are updated (eHive wins) or kept (fill), never added twice.
				const curStories = (cur.stories as { id: number; title: string }[]) ?? [];
				if (Array.isArray(obj.stories)) {
					obj.stories = (obj.stories as Record<string, unknown>[])
						.map((s) => {
							const hit = curStories.find((c) => c.title.toLowerCase() === String(s.title).toLowerCase());
							if (!hit) return s;
							if (cfg.options.rerun === 'fill') return null;
							const { visibility: _v, ...rest } = s;
							return { id: hit.id, ...rest };
						})
						.filter(Boolean);
				}
				const curVals = (cur.valuations as { id: number; amount: number; valuedOn: string }[]) ?? [];
				if (Array.isArray(obj.valuations))
					obj.valuations = (obj.valuations as Record<string, unknown>[]).filter((v) => !curVals.some((c) => c.valuedOn === v.valuedOn && Number(c.amount) === Number(v.amount)));
				// Visibility is set on a first import only, so publishing choices made here are kept.
				delete obj.visibility;
				delete obj.restrictedReason;
				if (cfg.options.rerun === 'fill') obj = onlyFillEmpty(obj, cur);
			}
		} else if (!obj.location) {
			unmapped.set(r.locationValue, (unmapped.get(r.locationValue) ?? 0) + 1);
		}
		objects.push(obj);
		rowOf.push(r.row);
	}
	const rights: Record<string, string> = {};
	for (const r of conv.rows) if (r.rights) rights[(r.ehiveId ? `id:${r.ehiveId}` : `acc:${r.accession ?? ''}`).toLowerCase()] = r.rights;
	return { objects, rowOf, skipped: conv.skipped, warnings: conv.warnings, unmapped: [...unmapped.entries()].map(([value, count]) => ({ value, count })), rights, matched: matchedIds.length };
}

/** The dry run of an eHive batch: what the JSON import would do with the converted rows. Nothing is saved. */
export async function ehiveDryRun(batch: Batch) {
	const cfg = ehiveConfig(batch);
	if (!cfg.saved) return null;
	const built = await buildObjects(batch);
	const plan = await planFile(built.objects, 'admin');
	const csvRow = (n: number) => built.rowOf[n - 1] ?? n;
	// A record whose eHive location has no code yet is reported once, on the Locations step, not again per record.
	const problems = built.unmapped.length ? plan.problems.filter((p) => p.field !== 'location.code') : plan.problems;
	return {
		counts: plan.counts,
		follows: plan.follows.length,
		matched: built.matched,
		skipped: built.skipped.slice(0, 200),
		skippedCount: built.skipped.length,
		unmapped: built.unmapped,
		problems: problems.slice(0, 500).map((p) => ({ ...p, row: csvRow(p.row) })),
		problemCount: problems.length,
		warnings: [...built.warnings, ...plan.warnings.map((w) => ({ ...w, row: csvRow(w.row) }))].sort((a, b) => a.row - b.row).slice(0, 300),
		warningCount: built.warnings.length + plan.warnings.length,
		unknownLocations: plan.unknownLocations.map((u) => ({ ...u, row: csvRow(u.row) })),
		newValues: plan.newValues,
		preview: plan.items
			.filter((i) => i.action !== 'unchanged')
			.slice(0, 100)
			.map((i) => ({ row: csvRow(i.row), action: i.action, number: i.number, title: i.title, changes: i.changes })),
		ok: plan.problems.length === 0 && plan.unknownLocations.length === 0 && built.unmapped.length === 0 && plan.counts.add + plan.counts.update > 0
	};
}

/** Run a queued eHive import (called by the import job). Returns how many objects changed. */
export async function runEhiveImport(batch: Batch, userId: string) {
	const built = await buildObjects(batch);
	if (built.unmapped.length) throw new Error('some eHive locations have no location code; check the Locations step again');
	const plan = await planFile(built.objects, 'admin');
	if (plan.problems.length || plan.unknownLocations.length) throw new Error('the file no longer passes the dry run; check it again');
	const undo = await applyPlan(plan, batch, userId, 'eHive import');
	const cfg = ehiveConfig(batch);
	// The rows are no longer needed; the rights of each record are kept for the images step.
	await db()
		.update(ib)
		.set({ status: 'imported', importedCount: changedCount(undo), importedAt: new Date(), rows: null, undo, mapping: { ...cfg, rights: built.rights } satisfies EhiveConfig })
		.where(eq(ib.id, batch.id));
}

// ---------------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------------

function imagesZipPath(batchId: number) {
	return join(config.mediaDir, 'import-zips', `ehive-${batchId}.zip`);
}

/** Objects of an imported eHive batch, with the names their image files may have. */
async function batchTargets(batch: Batch) {
	const undo = batch.undo as UndoRecord | null;
	const ids = undo ? [...new Set([...undo.created, ...undo.updated.map((u) => u.id), ...undo.moves.map((m) => m.id)])] : [];
	if (!ids.length) return [];
	const code = ehiveConfig(batch).ehiveIdCode;
	return db()
		.select({ id: o.id, accession: o.accessionNumber, ehiveId: code ? sql<string | null>`${o.userFields} ->> ${code}` : sql<string | null>`NULL`, status: o.status })
		.from(o)
		.where(inArray(o.id, ids));
}

/**
 * Match zip files to objects: "1987.12.3.jpg", then "1987.12.3-2.jpg", "1987.12.3_back.jpg" and
 * so on by accession number, or the same pattern with the eHive record id ("12345.jpg"). Exact
 * names come first so they become the primary image. Pure, so it is unit tested.
 */
export function matchEhiveImages(targets: { id: number; accession: string | null; ehiveId: string | null }[], paths: string[]) {
	const images = paths.filter((p) => !p.endsWith('/') && zipImageType(p) && !p.split('/').pop()!.startsWith('.') && !p.startsWith('__MACOSX/'));
	const stem = (p: string) => p.split('/').pop()!.replace(/\.[^.]+$/, '').toLowerCase();
	const keys = new Map<string, number>();
	for (const t of targets) {
		if (t.accession) keys.set(t.accession.toLowerCase(), t.id);
		if (t.ehiveId && !keys.has(t.ehiveId.toLowerCase())) keys.set(t.ehiveId.toLowerCase(), t.id);
	}
	const byObject = new Map<number, { path: string; exact: boolean }[]>();
	const unmatched: string[] = [];
	for (const p of images.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
		const s = stem(p);
		let id = keys.get(s);
		let exact = id !== undefined;
		if (id === undefined) {
			// The longest key the name starts with, followed by a separator.
			let best = '';
			for (const k of keys.keys()) if (k.length > best.length && s.startsWith(k) && /[-_ (]/.test(s.charAt(k.length))) best = k;
			if (best) ((id = keys.get(best)), (exact = false));
		}
		if (id === undefined) unmatched.push(p);
		else byObject.set(id, [...(byObject.get(id) ?? []), { path: p, exact }]);
	}
	for (const [id, list] of byObject) byObject.set(id, list.sort((a, b) => Number(b.exact) - Number(a.exact)));
	return { byObject: new Map([...byObject].map(([id, l]) => [id, l.map((x) => x.path)])), unmatched, imageCount: images.length };
}

/** Save an images zip for an imported eHive batch and add its images in the background. */
export async function startEhiveImages(id: number, zip: File, userId: string) {
	const [batch] = await db().select().from(ib).where(eq(ib.id, id));
	if (!batch || batch.mode !== 'ehive' || batch.status !== 'imported') throw new ImportRuleError('Images can be added once the import has run.');
	const cfg = ehiveConfig(batch);
	if (cfg.images?.status === 'running') throw new ImportRuleError('Images are already being added. This page updates when they are done.');
	if (!zip || zip.size === 0 || !/\.zip$/i.test(zip.name)) throw new ImportRuleError('Choose a .zip file of images.');
	if (zip.size > 500 * 1024 * 1024) throw new ImportRuleError('The zip is larger than 500 MB. Split the images into smaller zips and add them one at a time.');
	const path = imagesZipPath(id);
	await mkdir(join(config.mediaDir, 'import-zips'), { recursive: true });
	await writeFile(path, new Uint8Array(await zip.arrayBuffer()));
	let names: string[];
	try {
		names = await zipEntries(path);
	} catch {
		await rm(path, { force: true });
		throw new ImportRuleError('The zip could not be opened. It may be damaged or not a zip file.');
	}
	const images: EhiveImages = { status: 'running', filename: zip.name.slice(0, 200), at: new Date().toISOString(), added: 0, objects: 0, unmatched: [], failed: [], mediaIds: [...(cfg.images?.mediaIds ?? [])] };
	await db().update(ib).set({ mapping: { ...cfg, images } }).where(eq(ib.id, id));
	void addEhiveImages(batch, names, images, userId).catch(async (e) => {
		console.error('[ehive images]', e);
		await saveImages(id, { ...images, status: 'done', failed: [...images.failed, `the zip could not be read (${(e as Error).message})`] });
	});
}

async function saveImages(id: number, images: EhiveImages) {
	const [batch] = await db().select({ mapping: ib.mapping }).from(ib).where(eq(ib.id, id));
	await db().update(ib).set({ mapping: { ...ehiveConfig(batch), images } }).where(eq(ib.id, id));
}

async function addEhiveImages(batch: Batch, names: string[], images: EhiveImages, userId: string) {
	const cfg = ehiveConfig(batch);
	const targets = (await batchTargets(batch)).filter((t) => t.status !== 'deleted' && t.status !== 'exited');
	const { byObject, unmatched } = matchEhiveImages(targets, names);
	images.unmatched = unmatched.slice(0, 100);
	const rightsRows = await db().select({ id: schema.rights.id, label: schema.rights.label }).from(schema.rights).where(eq(schema.rights.active, true));
	const rightsId = new Map(rightsRows.map((r) => [r.label.toLowerCase(), r.id]));
	const { regional } = await getSettings('regional');
	const path = imagesZipPath(batch.id);
	const wanted = new Set([...byObject.values()].flat());
	const data = new Map<string, Buffer>();
	const pending = new Map(byObject);
	const flush = async (objectId: number) => {
		const files = pending.get(objectId)!;
		if (!files.every((f) => data.has(f))) return;
		pending.delete(objectId);
		// An image already on the object (same content) is not added again, so a zip can be loaded twice.
		const have = new Set(
			(await db().select({ c: schema.media.checksum }).from(schema.media).where(and(eq(schema.media.objectId, objectId), eq(schema.media.active, true)))).map((x) => x.c)
		);
		const fresh = files.filter((f) => !have.has(createHash('sha256').update(data.get(f)!).digest('hex')));
		for (const f of files) if (!fresh.includes(f)) data.delete(f);
		if (!fresh.length) return;
		const list = fresh.map((f) => new File([new Uint8Array(data.get(f)!)], f.split('/').pop()!, { type: zipImageType(f)! }));
		try {
			const created = await uploadMedia(objectId, list, userId);
			images.added += created.length;
			images.objects += 1;
			images.mediaIds.push(...created);
			const t = targets.find((x) => x.id === objectId)!;
			const label = cfg.rights?.[`id:${t.ehiveId ?? ''}`.toLowerCase()] ?? cfg.rights?.[`acc:${t.accession ?? ''}`.toLowerCase()];
			const rid = label ? rightsId.get(label.toLowerCase()) : undefined;
			if (rid && created.length) await db().update(schema.media).set({ rightsId: rid }).where(inArray(schema.media.id, created));
		} catch (e) {
			images.failed.push(e instanceof MediaRuleError ? e.message : `${files.join(', ')} (${(e as Error).message})`);
		}
		for (const f of files) data.delete(f);
	};
	await readZipEntries(
		path,
		wanted,
		async (name, buf) => {
			data.set(name, buf);
			for (const [objectId, files] of [...pending]) if (files.includes(name)) await flush(objectId);
		},
		regional.uploadLimitMb * 1024 * 1024,
		(name) => images.failed.push(`${name} is larger than the ${regional.uploadLimitMb} MB limit set in Settings`)
	);
	for (const [objectId, files] of [...pending]) {
		const readable = files.filter((f) => data.has(f));
		if (readable.length) {
			pending.set(objectId, readable);
			await flush(objectId);
		}
	}
	images.status = 'done';
	images.failed = images.failed.slice(0, 200);
	await rm(path, { force: true });
	await saveImages(batch.id, images);
	await audit({ userId, table: 'import_batch', recordId: batch.id, action: 'images', note: `${images.added} images added to ${images.objects} objects${images.failed.length ? `, ${images.failed.length} failed` : ''}` });
}

/** Retire every image the images step added (logical delete: the media rows are kept, inactive). */
export async function undoEhiveImages(id: number, userId: string) {
	const [batch] = await db().select().from(ib).where(eq(ib.id, id));
	const cfg = batch ? ehiveConfig(batch) : null;
	if (!cfg?.images || cfg.images.status !== 'done' || !cfg.images.mediaIds.length) throw new ImportRuleError('There are no added images to take off.');
	const ids = cfg.images.mediaIds;
	await db().transaction(async (tx) => {
		await tx.update(schema.media).set({ active: false, isPrimary: false, updatedBy: userId }).where(inArray(schema.media.id, ids));
		for (const mid of ids) await tx.insert(schema.auditLog).values({ userId, tableName: 'media', recordId: String(mid), action: 'retire', note: `eHive import ${id} images undone` });
	});
	await saveImages(id, { ...cfg.images, status: 'undone' });
	return ids.length;
}

/** True when an images zip is waiting for a batch (used to tidy up on cancel). */
export function hasEhiveZip(batchId: number) {
	return existsSync(imagesZipPath(batchId));
}
