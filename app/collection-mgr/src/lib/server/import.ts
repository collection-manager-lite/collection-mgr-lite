/**
 * CSV import (Spectrum: Object entry, or moving an existing collection in).
 *
 *   1. Upload: the file is read, columns are matched to fields, and the rows
 *      are kept on an import_batch row with status "checked".
 *   2. Dry run: every row is checked. If any location code is unknown or
 *      retired the whole batch is rejected: nobody creates locations during
 *      an import (Kevin, 2026-12-03). Other problems are listed by row.
 *   3. Import: a background job adds every row in one transaction, so either
 *      all rows go in or none do. Pick list values and collection groups are
 *      matched by name and added if missing.
 *   4. Undo: the whole batch is marked Deleted (logical delete) and its
 *      accession numbers are freed so a corrected file can be imported again.
 */
import { parseCsvRows } from '#lib/csv.ts';
import { autoMap, checkRows, importFields, mapRow, type ImportField, type ImportMode } from '#lib/import-fields.ts';
import { accessionSortKey, formatSequenceNumber, normaliseLocationCode } from '#lib/numbering.ts';
import { todayIn } from '#lib/format.ts';
import { displayToG, displayToMm, lengthUnit, weightUnit, type Units } from '#lib/units.ts';
import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { audit } from './audit';
import { db, schema } from './db';
import { enqueue, QUEUE_IMPORT, registerHandler } from './jobs';
import { getSettings } from './settings';

const ib = schema.importBatch;
const o = schema.object;
export class ImportRuleError extends Error {}

export const MAX_ROWS = 5000;
export const MAX_BYTES = 10 * 1024 * 1024;

interface StoredRows {
	headers: string[];
	rows: Record<string, string>[];
}

/** Fields for the current settings (units in headings, labelled custom fields). */
export async function currentFields(): Promise<ImportField[]> {
	const { regional, customFields } = await getSettings('regional', 'customFields');
	const u = regional.units as Units;
	const custom = [
		{ key: 'custom_text_1', def: customFields.text1, date: false },
		{ key: 'custom_text_2', def: customFields.text2, date: false },
		{ key: 'custom_text_3', def: customFields.text3, date: false },
		{ key: 'custom_date_1', def: customFields.date1, date: true },
		{ key: 'custom_date_2', def: customFields.date2, date: true }
	]
		.filter((c) => c.def.label)
		.map((c) => ({ key: c.key, label: c.def.label, date: c.date }));
	return importFields({ length: lengthUnit(u), weight: weightUnit(u) }, custom);
}

export async function createBatch(file: File, mode: ImportMode, userId: string): Promise<number> {
	if (!file || file.size === 0) throw new ImportRuleError('Choose a CSV file.');
	if (file.size > MAX_BYTES) throw new ImportRuleError('The file is larger than 10 MB. Split it into smaller files.');
	if (!/\.csv$/i.test(file.name) && !/csv|text\/plain|excel/.test(file.type)) throw new ImportRuleError('Choose a .csv file. In Excel use File, Save As, CSV UTF-8.');
	const text = await file.text();
	const all = parseCsvRows(text);
	if (all.length < 2) throw new ImportRuleError('The file needs a heading row and at least one object row.');
	const headers = all[0].map((h) => h.trim());
	if (new Set(headers.filter(Boolean)).size !== headers.filter(Boolean).length) throw new ImportRuleError('Two columns have the same heading. Give each column its own heading.');
	const body = all.slice(1);
	if (body.length > MAX_ROWS) throw new ImportRuleError(`The file has ${body.length} rows. Import at most ${MAX_ROWS} at a time.`);
	const rows = body.map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? '').trim()])));
	const mapping = autoMap(headers, await currentFields());
	const [row] = await db()
		.insert(ib)
		.values({ filename: file.name.slice(0, 200), mode, rowCount: rows.length, mapping, rows: { headers, rows } satisfies StoredRows, createdBy: userId })
		.returning({ id: ib.id });
	await audit({ userId, table: 'import_batch', recordId: row.id, action: 'create', note: `${file.name}, ${rows.length} rows` });
	return row.id;
}

export async function getBatch(id: number) {
	const [row] = await db()
		.select({
			batch: ib,
			createdByName: sql<string | null>`(SELECT first_name || ' ' || last_name FROM "user" u WHERE u.id = ${ib.createdBy})`
		})
		.from(ib)
		.where(eq(ib.id, id));
	return row ? { ...row.batch, createdByName: row.createdByName } : null;
}

/** The dry run: mapped rows, problems and unknown location codes. Nothing is saved. */
export async function dryRun(batch: NonNullable<Awaited<ReturnType<typeof getBatch>>>) {
	const fields = await currentFields();
	const stored = (batch.rows ?? { headers: [], rows: [] }) as StoredRows;
	const mapping = batch.mapping as Record<string, string>;
	const mapped = stored.rows.map((r) => mapRow(r, mapping));
	const locs = await db().select({ code: schema.location.code, active: schema.location.active }).from(schema.location);
	const existing = await db().select({ a: o.accessionNumber }).from(o).where(isNotNull(o.accessionNumber));
	const { problems, unknownLocations } = checkRows(mapped, fields, {
		mode: batch.mode as ImportMode,
		locationCodes: new Set(locs.filter((l) => l.active).map((l) => l.code.toUpperCase())),
		retiredCodes: new Set(locs.filter((l) => !l.active).map((l) => l.code.toUpperCase())),
		existingAccessions: new Set(existing.map((e) => e.a!))
	});
	const unmatched = stored.headers.filter((h) => h && !mapping[h]);
	return {
		fields,
		headers: stored.headers,
		preview: mapped.slice(0, 10),
		problems: problems.slice(0, 500),
		problemCount: problems.length,
		unknownLocations,
		unmatched,
		ok: problems.length === 0 && unknownLocations.length === 0 && stored.rows.length > 0
	};
}

export async function saveMapping(id: number, mapping: Record<string, string>, mode: ImportMode) {
	const batch = await getBatch(id);
	if (!batch || batch.status !== 'checked') throw new ImportRuleError('This import can no longer be changed.');
	const fields = new Set((await currentFields()).map((f) => f.key));
	const headers = new Set(((batch.rows as StoredRows | null)?.headers ?? []).filter(Boolean));
	const clean: Record<string, string> = {};
	const used = new Set<string>();
	for (const [h, k] of Object.entries(mapping)) {
		if (!headers.has(h) || !k || !fields.has(k)) continue;
		if (used.has(k)) throw new ImportRuleError(`Two columns are matched to the same field. Choose one column for each field.`);
		used.add(k);
		clean[h] = k;
	}
	await db().update(ib).set({ mapping: clean, mode }).where(eq(ib.id, id));
}

export async function startImport(id: number, userId: string) {
	const batch = await getBatch(id);
	if (!batch || batch.status !== 'checked') throw new ImportRuleError('This import has already run or was cancelled.');
	const check = await dryRun(batch);
	if (check.unknownLocations.length) throw new ImportRuleError('Some location codes do not exist, so nothing can be imported. Fix the file or ask an Admin to add the locations.');
	if (!check.ok) throw new ImportRuleError('Fix the problems listed first.');
	await db().update(ib).set({ status: 'running', error: null }).where(and(eq(ib.id, id), eq(ib.status, 'checked')));
	await audit({ userId, table: 'import_batch', recordId: id, action: 'import', note: `${batch.rowCount} rows` });
	const queued = await enqueue(QUEUE_IMPORT, { batchId: id, userId }, `import:${id}`).catch(() => false);
	if (!queued) void runImport(id, userId).catch((e) => console.error('[import]', e));
}

registerHandler(QUEUE_IMPORT, ({ batchId, userId }: { batchId: number; userId: string }) => runImport(batchId, userId));

export async function runImport(id: number, userId: string) {
	const batch = await getBatch(id);
	if (!batch || batch.status !== 'running') return;
	try {
		const n = await importRows(batch, userId);
		await db().update(ib).set({ status: 'imported', importedCount: n, importedAt: new Date(), rows: null }).where(eq(ib.id, id));
	} catch (err) {
		console.error('[import] batch', id, 'failed:', err);
		await db()
			.update(ib)
			.set({ status: 'checked', error: `Nothing was imported: ${((err as Error).message || String(err)).slice(0, 500)}` })
			.where(eq(ib.id, id));
	}
}

async function importRows(batch: NonNullable<Awaited<ReturnType<typeof getBatch>>>, userId: string): Promise<number> {
	const { regional, numbering, records } = await getSettings('regional', 'numbering', 'records');
	const units = regional.units as Units;
	const stored = batch.rows as StoredRows;
	const mapping = batch.mapping as Record<string, string>;
	const mode = batch.mode as ImportMode;
	const today = todayIn(regional.timeZone);
	const rows = stored.rows.map((r) => mapRow(r, mapping));

	return db().transaction(async (tx) => {
		const locs = await tx.select({ id: schema.location.id, code: schema.location.code }).from(schema.location).where(eq(schema.location.active, true));
		const locId = new Map(locs.map((l) => [l.code.toUpperCase(), l.id]));
		const cache = new Map<string, number>();
		const lookup = async (list: NonNullable<ImportField['list']>, label: string | undefined) => {
			if (!label) return null;
			const key = `${list}:${label.toLowerCase()}`;
			if (cache.has(key)) return cache.get(key)!;
			let [row] = await tx
				.select({ id: schema.lookup.id })
				.from(schema.lookup)
				.where(and(eq(schema.lookup.list, list), sql`lower(${schema.lookup.label}) = ${label.toLowerCase()}`));
			if (!row) {
				[row] = await tx.insert(schema.lookup).values({ list, label, sortOrder: 500 }).returning({ id: schema.lookup.id });
				await tx.insert(schema.auditLog).values({ userId, tableName: 'lookup', recordId: String(row.id), action: 'create', note: `Added by CSV import ${batch.id}` });
			}
			cache.set(key, row.id);
			return row.id;
		};
		const group = async (name: string | undefined) => {
			if (!name) return null;
			const key = `group:${name.toLowerCase()}`;
			if (cache.has(key)) return cache.get(key)!;
			let [row] = await tx
				.select({ id: schema.collectionGroup.id })
				.from(schema.collectionGroup)
				.where(and(sql`lower(${schema.collectionGroup.name}) = ${name.toLowerCase()}`, eq(schema.collectionGroup.active, true)));
			if (!row) {
				[row] = await tx.insert(schema.collectionGroup).values({ name, createdBy: userId, updatedBy: userId }).returning({ id: schema.collectionGroup.id });
				await tx.insert(schema.auditLog).values({ userId, tableName: 'collection_group', recordId: String(row.id), action: 'create', note: `Added by CSV import ${batch.id}` });
			}
			cache.set(key, row.id);
			return row.id;
		};
		const party = async (name: string | undefined) => {
			if (!name) return null;
			const key = `party:${name.toLowerCase()}`;
			if (cache.has(key)) return cache.get(key)!;
			let [row] = await tx
				.select({ id: schema.party.id })
				.from(schema.party)
				.where(and(sql`lower(${schema.party.name}) = ${name.toLowerCase()}`, eq(schema.party.active, true)));
			if (!row) [row] = await tx.insert(schema.party).values({ name, kind: 'unknown', createdBy: userId, updatedBy: userId }).returning({ id: schema.party.id });
			cache.set(key, row.id);
			return row.id;
		};
		const nextNumber = async () => {
			for (;;) {
				const [{ n }] = (await tx.execute(sql`SELECT nextval('object_number_seq')::int AS n`)) as unknown as { n: number }[];
				const num = formatSequenceNumber(numbering.objectPrefix, numbering.objectDigits, n);
				const taken = await tx.select({ id: o.id }).from(o).where(eq(o.objectNumber, num));
				if (!taken.length) return num;
			}
		};
		// New arrivals in one file share one receipt number.
		let receipt: string | null = null;
		if (mode === 'received') {
			const [{ n }] = (await tx.execute(sql`SELECT nextval('receipt_number_seq')::int AS n`)) as unknown as { n: number }[];
			receipt = formatSequenceNumber(numbering.receiptPrefix, numbering.receiptDigits, n);
		}
		const num = (v: string | undefined) => (v ? Number(v) : null);
		let count = 0;
		for (const r of rows) {
			const locationId = locId.get(normaliseLocationCode(r.location_code ?? ''));
			if (!locationId) throw new Error(`Unknown location code ${r.location_code}`);
			const vis = (r.visibility?.toLowerCase() as 'public' | 'private' | 'restricted' | undefined) ?? records.defaultVisibility;
			const restrictedReasonId = await lookup('restricted_reason', r.restricted_reason);
			const visibility = vis === 'restricted' && !restrictedReasonId ? 'private' : vis;
			const materialIds: number[] = [];
			for (const m of (r.materials ?? '').split(';').map((x) => x.trim()).filter(Boolean)) materialIds.push((await lookup('material', m))!);
			const sourceId = await party(r.source);
			const accessioned = mode === 'accessioned';
			const objectNumber = await nextNumber();
			const [created] = await tx
				.insert(o)
				.values({
					objectNumber,
					accessionNumber: accessioned ? r.accession_number : null,
					accessionSortKey: accessioned && r.accession_number ? accessionSortKey(r.accession_number) : null,
					status: accessioned ? 'accessioned' : 'received',
					title: r.title,
					description: r.description ?? null,
					objectTypeId: await lookup('object_type', r.object_type),
					materialIds,
					subjectTags: (r.subject_tags ?? '').split(';').map((x) => x.trim()).filter(Boolean),
					maker: r.maker ?? null,
					dateMade: r.date_made ?? null,
					dateMadeFrom: num(r.date_made_from),
					dateMadeTo: num(r.date_made_to),
					heightMm: displayToMm(num(r.height), units),
					widthMm: displayToMm(num(r.width), units),
					depthMm: displayToMm(num(r.depth), units),
					weightG: displayToG(num(r.weight), units),
					dimensionsNote: r.dimensions_note ?? null,
					creditLine: r.credit_line ?? null,
					inscription: r.inscription ?? null,
					conditionId: await lookup('condition', r.condition),
					conditionNote: r.condition_note ?? null,
					conditionDate: r.condition_date ?? null,
					notes: r.notes ?? null,
					collectionGroupId: await group(r.collection),
					currentLocationId: locationId,
					visibility,
					restrictedReasonId: visibility === 'restricted' ? restrictedReasonId : null,
					customText1: r.custom_text_1 ?? null,
					customText2: r.custom_text_2 ?? null,
					customText3: r.custom_text_3 ?? null,
					customDate1: r.custom_date_1 ?? null,
					customDate2: r.custom_date_2 ?? null,
					receiptNumber: receipt,
					entryDate: r.entry_date ?? today,
					entryReasonId: await lookup('entry_reason', r.entry_reason),
					entryPartyId: sourceId,
					entryNote: `Imported from ${batch.filename} (import ${batch.id})`,
					acquisitionMethodId: await lookup('acquisition_method', r.acquisition_method),
					acquisitionPartyId: accessioned ? sourceId : null,
					acquisitionDate: r.acquisition_date ?? null,
					accessionedAt: accessioned ? new Date() : null,
					accessionedBy: accessioned ? userId : null,
					importBatchId: batch.id,
					createdBy: userId,
					updatedBy: userId
				})
				.returning({ id: o.id });
			await tx.insert(schema.movement).values({ objectId: created.id, toLocationId: locationId, movedBy: userId, reason: 'CSV import' });
			await tx.insert(schema.procedureEvent).values({ objectId: created.id, type: 'import', userId, details: { batchId: batch.id, mode } });
			await tx.insert(schema.auditLog).values({ userId, tableName: 'object', recordId: String(created.id), action: 'import', note: `CSV import ${batch.id}` });
			count++;
		}
		return count;
	});
}

/** Undo a whole import: every object from it is marked Deleted, and accession numbers are freed. */
export async function undoImport(id: number, userId: string) {
	const batch = await getBatch(id);
	if (!batch || batch.status !== 'imported') throw new ImportRuleError('Only a finished import can be undone.');
	const rows = await db().select({ id: o.id, status: o.status, accessionNumber: o.accessionNumber }).from(o).where(eq(o.importBatchId, id));
	await db().transaction(async (tx) => {
		for (const r of rows) {
			if (r.status === 'deleted') continue;
			await tx
				.update(o)
				.set({ status: 'deleted', statusBeforeDelete: r.status, accessionNumber: null, accessionSortKey: null, updatedBy: userId })
				.where(eq(o.id, r.id));
			await tx.insert(schema.procedureEvent).values({ objectId: r.id, type: 'import_undo', userId, details: { batchId: id, accessionNumber: r.accessionNumber } });
			await tx
				.insert(schema.auditLog)
				.values({ userId, tableName: 'object', recordId: String(r.id), action: 'import-undo', changes: { status: { before: r.status, after: 'deleted' }, accessionNumber: { before: r.accessionNumber, after: null } } });
		}
		await tx.update(ib).set({ status: 'undone', undoneAt: new Date(), undoneBy: userId }).where(eq(ib.id, id));
	});
	await audit({ userId, table: 'import_batch', recordId: id, action: 'import-undo', note: `${rows.length} objects` });
	return rows.length;
}

/** Cancel a checked import that has not run (the rows are dropped). */
export async function cancelBatch(id: number, userId: string) {
	const batch = await getBatch(id);
	if (!batch || batch.status !== 'checked') throw new ImportRuleError('This import cannot be cancelled.');
	await db().update(ib).set({ status: 'failed', error: 'Cancelled', rows: null }).where(eq(ib.id, id));
	await audit({ userId, table: 'import_batch', recordId: id, action: 'cancel' });
}

export async function recentBatches(limit = 20) {
	return db()
		.select({
			id: ib.id,
			status: ib.status,
			filename: ib.filename,
			mode: ib.mode,
			rowCount: ib.rowCount,
			importedCount: ib.importedCount,
			createdAt: ib.createdAt,
			importedAt: ib.importedAt,
			undoneAt: ib.undoneAt,
			error: ib.error,
			createdByName: sql<string | null>`(SELECT first_name || ' ' || last_name FROM "user" u WHERE u.id = ${ib.createdBy})`
		})
		.from(ib)
		.orderBy(desc(ib.id))
		.limit(limit);
}

/** Objects created by a batch (for the result page). */
export async function batchObjects(id: number, limit = 50) {
	return db()
		.select({ objectNumber: o.objectNumber, accessionNumber: o.accessionNumber, title: o.title, status: o.status })
		.from(o)
		.where(eq(o.importBatchId, id))
		.orderBy(o.id)
		.limit(limit);
}

/** Template: every field as a heading plus one example row using a real location code. */
export async function templateCsv(): Promise<{ header: string[]; example: string[] }> {
	const fields = await currentFields();
	const [loc] = await db().select({ code: schema.location.code }).from(schema.location).where(eq(schema.location.active, true)).orderBy(schema.location.sortOrder).limit(1);
	const example: Record<string, string> = {
		title: 'Tea cup, blue willow pattern',
		location_code: loc?.code ?? 'INTAKE',
		accession_number: '1987.12.3',
		description: 'Porcelain tea cup with blue willow transfer print.',
		object_type: 'Ceramic',
		materials: 'Ceramic',
		subject_tags: 'tea; domestic life',
		maker: 'Johnson Brothers',
		date_made: 'about 1930s',
		date_made_from: '1930',
		date_made_to: '1939',
		height: '65',
		width: '90',
		depth: '90',
		weight: '120',
		credit_line: 'Gift of the Smith family',
		condition: 'Good',
		collection: 'Smith family collection',
		visibility: 'Private',
		source: 'Smith family',
		acquisition_method: 'Donation',
		acquisition_date: '1987-06-01'
	};
	return { header: fields.map((f) => f.header), example: fields.map((f) => example[f.key] ?? '') };
}
