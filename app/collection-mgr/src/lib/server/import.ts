/**
 * CSV import (Spectrum: Object entry, or moving an existing collection in).
 *
 *   1. Upload: the file is read, columns are matched to fields, and the rows
 *      are kept on an import_batch row with status "checked".
 *   2. Dry run: every row is checked. If any location code is unknown or
 *      retired the whole batch is rejected: nobody creates locations during
 *      an import (the Team, 2026-12-03). Other problems are listed by row.
 *   3. Import: a background job adds every row in one transaction, so either
 *      all rows go in or none do. Pick list values and collection groups are
 *      matched by name and added if missing.
 *   Optional images zip: uploaded with the CSV and kept in the media folder
 *   until the import ends. Files are matched to rows by the images column or
 *   by accession number (see matchImages), checked in the dry run, and added
 *   as media after the rows are saved. The first match becomes primary.
 *   4. Undo: the whole batch is marked Deleted (logical delete) and its
 *      accession numbers are freed so a corrected file can be imported again.
 *
 * JSON, stories and eHive batches share this module's batch handling (start, run, undo, cancel);
 * their planning lives in import-json.ts, import-stories.ts and import-ehive.ts.
 */
import { parseCsvRows } from '#lib/csv.ts';
import { autoMap, checkRows, importFields, mapRow, matchImages, zipImageType, type ImportField, type ImportMode } from '#lib/import-fields.ts';
import { accessionSortKey, formatSequenceNumber, normaliseLocationCode } from '#lib/numbering.ts';
import { todayIn } from '#lib/format.ts';
import { displayToG, displayToMm, lengthUnit, weightUnit, type Units } from '#lib/units.ts';
import { mergeUserFieldValues, parseUserFieldValue, type UserFieldValue } from '#lib/user-fields.ts';
import { and, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { audit } from './audit';
import { db, schema } from './db';
import { config } from './env';
import { enqueue, QUEUE_IMPORT, registerHandler } from './jobs';
import { MediaRuleError, uploadMedia } from './media';
import { applyPlan, changedCount, JsonImportError, MAX_JSON_MB, planFile, readObjectsFile, undoJsonImport, type UndoRecord } from './import-json';
import { MAX_STORIES_MB, planStoriesFile, readStoriesFile, storiesChangedCount } from './import-stories';
import { getSettings } from './settings';
import { userFieldsFor } from './user-fields';

const ib = schema.importBatch;
const o = schema.object;
/** Thrown when an import cannot go ahead; routes show its message to the person. */
export class ImportRuleError extends Error {}

export const MAX_ROWS = 5000;
export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_ZIP_MB = 500;

/** Where a batch's images zip waits until the import ends. */
function zipPath(batchId: number) {
	return join(config.mediaDir, 'import-zips', `${batchId}.zip`);
}

/** True when an import batch came with an images zip. */
export function hasImagesZip(batchId: number) {
	return existsSync(zipPath(batchId));
}

async function removeZip(batchId: number) {
	await rm(zipPath(batchId), { force: true }).catch(() => {});
}

async function openZip(path: string) {
	const yauzl = await import('yauzl');
	return new Promise<import('yauzl').ZipFile>((res, rej) => yauzl.open(path, { lazyEntries: true, autoClose: false }, (e, z) => (e || !z ? rej(e ?? new Error('zip')) : res(z))));
}

/** Names of every file in a zip (central directory only, so it is quick). */
export async function zipEntries(path: string): Promise<string[]> {
	const zip = await openZip(path);
	try {
		const names: string[] = [];
		await new Promise<void>((resolve, reject) => {
			zip.on('entry', (e: import('yauzl').Entry) => {
				names.push(e.fileName);
				zip.readEntry();
			});
			zip.on('end', () => resolve());
			zip.on('error', reject);
			zip.readEntry();
		});
		return names;
	} finally {
		zip.close();
	}
}

/**
 * Read the named entries of a zip into memory, one callback per entry. An entry larger than
 * maxBytes once unpacked is skipped (and reported) without reading it, so a small zip that
 * unpacks to gigabytes cannot exhaust memory (security review M4, the Team, 5 December 2026).
 */
export async function readZipEntries(
	path: string,
	wanted: Set<string>,
	each: (name: string, data: Buffer) => Promise<void>,
	maxBytes: number,
	tooBig: (name: string) => void = () => {}
) {
	const zip = await openZip(path);
	try {
		await new Promise<void>((resolve, reject) => {
			zip.on('entry', (e: import('yauzl').Entry) => {
				if (!wanted.has(e.fileName)) return zip.readEntry();
				if (e.uncompressedSize > maxBytes) {
					tooBig(e.fileName);
					return zip.readEntry();
				}
				zip.openReadStream(e, (err, s) => {
					if (err || !s) return reject(err);
					const chunks: Buffer[] = [];
					let total = 0;
					s.on('data', (c: Buffer) => {
						total += c.length;
						// yauzl checks the real size against the header too; this is a second guard.
						if (total > maxBytes) return s.destroy(new Error(`${e.fileName} is larger than its zip entry says`));
						chunks.push(c);
					});
					s.on('error', reject);
					s.on('end', () => {
						each(e.fileName, Buffer.concat(chunks))
							.then(() => zip.readEntry())
							.catch(reject);
					});
				});
			});
			zip.on('end', () => resolve());
			zip.on('error', reject);
			zip.readEntry();
		});
	} finally {
		zip.close();
	}
}

interface StoredRows {
	headers: string[];
	rows: Record<string, string>[];
}

/**
 * Fields for the current settings (units in headings) and the active user fields on objects.
 * Restricted user fields are included only when the person is an Admin, so a User can neither
 * export nor import them.
 */
export async function currentFields(userId?: string | null): Promise<ImportField[]> {
	const { regional } = await getSettings('regional');
	const u = regional.units as Units;
	const defs = await userFieldsFor('object', await roleOf(userId ?? null));
	return importFields({ length: lengthUnit(u), weight: weightUnit(u) }, defs);
}

/** Save an uploaded CSV (or JSON) file, and optional images zip, as a new import batch, ready for column mapping and the dry run. */
export async function createBatch(file: File, mode: ImportMode, userId: string, images?: File | null): Promise<number> {
	const zip = images && images.size > 0 ? images : null;
	if (zip) {
		if (!/\.zip$/i.test(zip.name)) throw new ImportRuleError('The images file must be a .zip file.');
		if (zip.size > MAX_ZIP_MB * 1024 * 1024) throw new ImportRuleError(`The images zip is larger than ${MAX_ZIP_MB} MB. Split the file and its images into smaller batches.`);
	}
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
	const mapping = autoMap(headers, await currentFields(userId));
	const [row] = await db()
		.insert(ib)
		.values({ filename: file.name.slice(0, 200), mode, rowCount: rows.length, mapping, rows: { headers, rows } satisfies StoredRows, createdBy: userId })
		.returning({ id: ib.id });
	if (zip) {
		const path = zipPath(row.id);
		await mkdir(join(config.mediaDir, 'import-zips'), { recursive: true });
		await writeFile(path, new Uint8Array(await zip.arrayBuffer()));
		try {
			await zipEntries(path);
		} catch {
			await removeZip(row.id);
			await db().update(ib).set({ status: 'failed', error: 'Cancelled: the images zip could not be read', rows: null }).where(eq(ib.id, row.id));
			throw new ImportRuleError('The images zip could not be opened. It may be damaged or not a zip file.');
		}
	}
	await audit({ userId, table: 'import_batch', recordId: row.id, action: 'create', note: `${file.name}, ${rows.length} rows${zip ? `, images ${zip.name}` : ''}` });
	return row.id;
}

/** Upload a JSON objects file (made by Export JSON). It is checked against the format straight away. */
export async function createJsonBatch(file: File, userId: string): Promise<number> {
	if (!file || file.size === 0) throw new ImportRuleError('Choose a JSON file.');
	if (file.size > MAX_JSON_MB * 1024 * 1024) throw new ImportRuleError(`The file is larger than ${MAX_JSON_MB} MB. Filter the Objects list before exporting, or split the file.`);
	if (!/\.json$/i.test(file.name) && !/json/.test(file.type)) throw new ImportRuleError('Choose a .json file made by Export JSON.');
	let objects: Record<string, unknown>[];
	try {
		objects = readObjectsFile(await file.text());
	} catch (e) {
		if (e instanceof JsonImportError) throw new ImportRuleError(e.message);
		throw e;
	}
	const [row] = await db()
		.insert(ib)
		.values({ filename: file.name.slice(0, 200), mode: 'json', rowCount: objects.length, mapping: {}, rows: { objects }, createdBy: userId })
		.returning({ id: ib.id });
	await audit({ userId, table: 'import_batch', recordId: row.id, action: 'create', note: `${file.name}, ${objects.length} objects (JSON)` });
	return row.id;
}

/** Upload a stories file. It is checked against the format straight away. */
export async function createStoriesBatch(file: File, userId: string): Promise<number> {
	if (!file || file.size === 0) throw new ImportRuleError('Choose a JSON file of stories.');
	if (file.size > MAX_STORIES_MB * 1024 * 1024) throw new ImportRuleError(`The file is larger than ${MAX_STORIES_MB} MB. Split it into smaller files.`);
	if (!/\.json$/i.test(file.name) && !/json/.test(file.type)) throw new ImportRuleError('Choose a .json stories file.');
	let stories: Record<string, unknown>[];
	try {
		stories = readStoriesFile(await file.text());
	} catch (e) {
		if (e instanceof JsonImportError) throw new ImportRuleError(e.message);
		throw e;
	}
	const [row] = await db()
		.insert(ib)
		.values({ filename: file.name.slice(0, 200), mode: 'stories', rowCount: stories.length, mapping: {}, rows: { stories }, createdBy: userId })
		.returning({ id: ib.id });
	await audit({ userId, table: 'import_batch', recordId: row.id, action: 'create', note: `${file.name}, ${stories.length} stories (JSON)` });
	return row.id;
}

type Batch = NonNullable<Awaited<ReturnType<typeof getBatch>>>;
const jsonObjects = (batch: Batch) => ((batch.rows as { objects?: Record<string, unknown>[] } | null)?.objects ?? []);
/** Role of the person who uploaded a batch: restricted user fields are only imported for an Admin. */
async function roleOf(userId: string | null) {
	if (!userId) return null;
	const [who] = await db().select({ role: schema.user.role }).from(schema.user).where(eq(schema.user.id, userId));
	return who?.role ?? null;
}

/** The dry run of a JSON import: what would be added and changed, and any problems. Nothing is saved. */
export async function jsonDryRun(batch: Batch) {
	const plan = await planFile(jsonObjects(batch), await roleOf(batch.createdBy));
	return {
		counts: plan.counts,
		follows: plan.follows.length,
		problems: plan.problems.slice(0, 500),
		problemCount: plan.problems.length,
		warnings: plan.warnings.slice(0, 100),
		unknownLocations: plan.unknownLocations,
		newValues: plan.newValues,
		preview: plan.items
			.filter((i) => i.action !== 'unchanged')
			.slice(0, 100)
			.map((i) => ({ row: i.row, action: i.action, number: i.number, title: i.title, changes: i.changes })),
		ok: plan.problems.length === 0 && plan.unknownLocations.length === 0 && plan.counts.add + plan.counts.update > 0
	};
}

const storyEntries = (batch: Batch) => ((batch.rows as { stories?: Record<string, unknown>[] } | null)?.stories ?? []);

/** The dry run of a stories file: which stories would be added and changed, and any problems. Nothing is saved. */
export async function storiesDryRun(batch: Batch) {
	const { plan, preview, counts } = await planStoriesFile(storyEntries(batch), await roleOf(batch.createdBy));
	return {
		counts,
		problems: plan.problems.slice(0, 500),
		problemCount: plan.problems.length,
		warnings: plan.warnings.slice(0, 100),
		warningCount: plan.warnings.length,
		unknownLocations: [] as { row: number; code: string; retired: boolean }[],
		newValues: plan.newValues,
		preview: preview.slice(0, 200),
		ok: plan.problems.length === 0 && counts.add + counts.update > 0
	};
}

/** One import batch with who made it, or null. */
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
	const fields = await currentFields(batch.createdBy);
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
	let images: { imageCount: number; matchedImages: number; matchedRows: number; unused: string[]; usesColumn: boolean } | null = null;
	if (hasImagesZip(batch.id)) {
		const m = matchImages(mapped, await zipEntries(zipPath(batch.id)));
		problems.push(...m.problems);
		problems.sort((a, b) => a.row - b.row);
		images = {
			imageCount: m.imageCount,
			matchedImages: [...m.byRow.values()].reduce((n, f) => n + f.length, 0),
			matchedRows: m.byRow.size,
			unused: m.unused.slice(0, 50),
			usesColumn: mapped.some((r) => r.images)
		};
	}
	return {
		images,
		fields,
		headers: stored.headers,
		preview: mapped.slice(0, 10),
		problems: problems.slice(0, 500),
		problemCount: problems.length,
		unknownLocations,
		unmatched,
		listsImagesWithoutZip: !images && mapped.some((r) => r.images),
		ok: problems.length === 0 && unknownLocations.length === 0 && stored.rows.length > 0
	};
}

/** Save the column mapping and mode for a checked batch. */
export async function saveMapping(id: number, mapping: Record<string, string>, mode: ImportMode) {
	const batch = await getBatch(id);
	if (!batch || batch.status !== 'checked') throw new ImportRuleError('This import can no longer be changed.');
	const fields = new Set((await currentFields(batch.createdBy)).map((f) => f.key));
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

/** Run the dry run again and, if it passes, queue the import to run in the background. */
export async function startImport(id: number, userId: string) {
	const batch = await getBatch(id);
	if (!batch || batch.status !== 'checked') throw new ImportRuleError('This import has already run or was cancelled.');
	const check =
		batch.mode === 'ehive'
			? await (await import('./import-ehive')).ehiveDryRun(batch)
			: batch.mode === 'json'
				? await jsonDryRun(batch)
				: batch.mode === 'stories'
					? await storiesDryRun(batch)
					: await dryRun(batch);
	if (!check) throw new ImportRuleError('Save the mapping first, then check the dry run.');
	if ('unmapped' in check && (check.unmapped as unknown[]).length) throw new ImportRuleError('Some eHive locations have no location code yet. Choose one for each on the Locations step.');
	if (check.unknownLocations.length) throw new ImportRuleError('Some location codes do not exist, so nothing can be imported. Fix the file or ask an Admin to add the locations.');
	if (!check.ok) throw new ImportRuleError(check.problemCount ? 'Fix the problems listed first.' : 'Nothing in this file would change anything.');
	await db().update(ib).set({ status: 'running', error: null }).where(and(eq(ib.id, id), eq(ib.status, 'checked')));
	await audit({ userId, table: 'import_batch', recordId: id, action: 'import', note: `${batch.rowCount} rows` });
	const queued = await enqueue(QUEUE_IMPORT, { batchId: id, userId }, `import:${id}`).catch(() => false);
	if (!queued) void runImport(id, userId).catch((e) => console.error('[import]', e));
}

registerHandler(QUEUE_IMPORT, ({ batchId, userId }: { batchId: number; userId: string }) => runImport(batchId, userId));

/** Run a queued import (the job handler). Writes the undo record so the whole batch can be undone. */
export async function runImport(id: number, userId: string) {
	const batch = await getBatch(id);
	if (!batch || batch.status !== 'running') return;
	try {
		if (batch.mode === 'stories') {
			// Planned again here, so the import works from the stories as they are now.
			const { plan } = await planStoriesFile(storyEntries(batch), await roleOf(batch.createdBy));
			if (plan.problems.length) throw new Error('the file no longer passes the dry run; check it again');
			const undo = await applyPlan(plan, batch, userId, 'Stories import');
			await db().update(ib).set({ status: 'imported', importedCount: storiesChangedCount(undo), importedAt: new Date(), rows: null, undo }).where(eq(ib.id, id));
			return;
		}
		if (batch.mode === 'ehive') {
			// Converted and planned again here, so the import works from the records as they are now.
			await (await import('./import-ehive')).runEhiveImport(batch, userId);
			return;
		}
		if (batch.mode === 'json') {
			// Planned again here, so the import works from the records as they are now.
			const plan = await planFile(jsonObjects(batch), await roleOf(batch.createdBy));
			if (plan.problems.length || plan.unknownLocations.length) throw new Error('the file no longer passes the dry run; check it again');
			const undo = await applyPlan(plan, batch, userId);
			await db().update(ib).set({ status: 'imported', importedCount: changedCount(undo), importedAt: new Date(), rows: null, undo }).where(eq(ib.id, id));
			return;
		}
		const ids = await importRows(batch, userId);
		await db().update(ib).set({ status: 'imported', importedCount: ids.length, importedAt: new Date(), rows: null }).where(eq(ib.id, id));
		if (hasImagesZip(id)) {
			// The records are saved; images are added one object at a time and a failure is reported, not rolled back.
			const failed = await addImages(batch, ids, userId).catch((e: Error) => [`the images zip could not be read (${e.message})`]);
			await removeZip(id);
			if (failed.length) {
				await db()
					.update(ib)
					.set({ error: `The objects were imported, but ${failed.length} image${failed.length === 1 ? '' : 's'} could not be added: ${failed.slice(0, 5).join('; ')}${failed.length > 5 ? '; and more' : ''}. Add them on each object's Media tab.`.slice(0, 1000) })
					.where(eq(ib.id, id));
			}
		}
	} catch (err) {
		console.error('[import] batch', id, 'failed:', err);
		await db()
			.update(ib)
			.set({ status: 'checked', error: `Nothing was imported: ${((err as Error).message || String(err)).slice(0, 500)}` })
			.where(eq(ib.id, id));
	}
}

/** Add the matched images to the new objects. Returns a message for each file that could not be added. */
async function addImages(batch: NonNullable<Awaited<ReturnType<typeof getBatch>>>, ids: number[], userId: string): Promise<string[]> {
	const stored = batch.rows as StoredRows;
	const rows = stored.rows.map((r) => mapRow(r, batch.mapping as Record<string, string>));
	const path = zipPath(batch.id);
	const { byRow } = matchImages(rows, await zipEntries(path));
	const wanted = new Set([...byRow.values()].flat());
	const data = new Map<string, Buffer>();
	const failed: string[] = [];
	let added = 0;
	// Read each object's files, then add them together so the first listed becomes primary.
	const pending = new Map<number, string[]>([...byRow.entries()].map(([i, f]) => [i, [...f]]));
	const flush = async (i: number) => {
		const files = pending.get(i)!;
		if (!files.every((f) => data.has(f))) return;
		pending.delete(i);
		const list = files.map((f) => new File([new Uint8Array(data.get(f)!)], f.split('/').pop()!, { type: zipImageType(f)! }));
		try {
			await uploadMedia(ids[i], list, userId);
			added += list.length;
		} catch (e) {
			if (e instanceof MediaRuleError) failed.push(e.message);
			else failed.push(`${files.join(', ')} (${(e as Error).message})`);
		}
		// Free memory for files no other row still needs.
		for (const f of files) if (![...pending.values()].some((p) => p.includes(f))) data.delete(f);
	};
	const { uploadLimitMb } = (await getSettings('regional')).regional;
	const skipped = new Set<string>();
	await readZipEntries(
		path,
		wanted,
		async (name, buf) => {
			data.set(name, buf);
			for (const [i, files] of [...pending.entries()]) if (files.includes(name)) await flush(i);
		},
		uploadLimitMb * 1024 * 1024,
		(name) => {
			skipped.add(name);
			failed.push(`${name} is larger than the ${uploadLimitMb} MB limit set in Settings`);
		}
	);
	for (const [i, files] of [...pending.entries()]) if (files.some((f) => skipped.has(f))) pending.set(i, files.filter((f) => !skipped.has(f)));
	for (const [i, files] of [...pending.entries()]) if (files.length && files.every((f) => data.has(f))) await flush(i);
	for (const [i, files] of [...pending.entries()]) if (!files.length) pending.delete(i);
	for (const [, files] of pending) failed.push(...files.map((f) => `${f} could not be read from the zip`));
	await audit({ userId, table: 'import_batch', recordId: batch.id, action: 'images', note: `${added} images added${failed.length ? `, ${failed.length} failed` : ''}` });
	return failed;
}

async function importRows(batch: NonNullable<Awaited<ReturnType<typeof getBatch>>>, userId: string): Promise<number[]> {
	const { regional, numbering, records } = await getSettings('regional', 'numbering', 'records');
	const units = regional.units as Units;
	const stored = batch.rows as StoredRows;
	const mapping = batch.mapping as Record<string, string>;
	const mode = batch.mode as ImportMode;
	const today = todayIn(regional.timeZone);
	const rows = stored.rows.map((r) => mapRow(r, mapping));
	// User field columns are "uf:<code>"; the dry run has checked every value, so parsing here only normalises.
	const userFields = (await currentFields(batch.createdBy)).filter((f) => f.userField);
	const userFieldValues = (r: Record<string, string>) => {
		const out: Record<string, UserFieldValue | null> = {};
		for (const f of userFields) {
			const p = parseUserFieldValue({ ...f.userField!, name: f.header }, r[f.key]);
			if ('value' in p) out[f.userField!.code] = p.value;
		}
		return mergeUserFieldValues({}, out);
	};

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
		const ids: number[] = [];
		for (const r of rows) {
			const locationId = locId.get(normaliseLocationCode(r.location_code ?? ''));
			if (!locationId) throw new Error(`Unknown location code ${r.location_code}`);
			const vis = (r.visibility?.toLowerCase() as 'public' | 'private' | 'restricted' | undefined) ?? records.defaultVisibility;
			const restrictedReasonId = await lookup('restricted_reason', r.restricted_reason);
			const visibility = vis === 'restricted' && !restrictedReasonId ? 'private' : vis;
			const materialIds: number[] = [];
			for (const m of (r.materials ?? '').split(';').map((x) => x.trim()).filter(Boolean)) materialIds.push((await lookup('material', m))!);
			const hazardIds: number[] = [];
			for (const h of (r.hazards ?? '').split(';').map((x) => x.trim()).filter(Boolean)) hazardIds.push((await lookup('hazard', h))!);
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
					hazardIds: [...new Set(hazardIds)],
					hazardNote: r.hazard_note ?? null,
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
					userFields: userFieldValues(r),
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
			ids.push(created.id);
		}
		return ids;
	});
}

/** Undo a whole import: every object from it is marked Deleted, and accession numbers are freed. */
export async function undoImport(id: number, userId: string) {
	const batch = await getBatch(id);
	if (!batch || batch.status !== 'imported') throw new ImportRuleError('Only a finished import can be undone.');
	if (batch.mode === 'json' || batch.mode === 'stories' || batch.mode === 'ehive') {
		// Claim the batch first so pressing Undo twice cannot put things back twice.
		const [claimed] = await db().update(ib).set({ status: 'undone', undoneAt: new Date(), undoneBy: userId }).where(and(eq(ib.id, id), eq(ib.status, 'imported'))).returning({ id: ib.id });
		if (!claimed) throw new ImportRuleError('Only a finished import can be undone.');
		try {
			await undoJsonImport(id, batch.undo as UndoRecord, userId, batch.mode === 'stories' ? 'Stories import' : batch.mode === 'ehive' ? 'eHive import' : 'JSON import');
		} catch (e) {
			await db().update(ib).set({ status: 'imported', undoneAt: null, undoneBy: null }).where(eq(ib.id, id));
			throw e;
		}
		return batch.mode === 'stories' ? storiesChangedCount(batch.undo as UndoRecord) : changedCount(batch.undo as UndoRecord);
	}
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
	await removeZip(id);
	await audit({ userId, table: 'import_batch', recordId: id, action: 'cancel' });
}

/** Recent imports, newest first; optionally only one kind (csv covers received and accessioned). */
export async function recentBatches(limit = 20, kind?: 'csv' | 'json' | 'stories' | 'ehive') {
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
		.where(kind === 'csv' ? inArray(ib.mode, ['received', 'accessioned']) : kind ? eq(ib.mode, kind) : undefined)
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
export async function templateCsv(userId?: string | null): Promise<{ header: string[]; example: string[] }> {
	const fields = await currentFields(userId);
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
		images: '1987.12.3.jpg; 1987.12.3-base.jpg',
		source: 'Smith family',
		acquisition_method: 'Donation',
		acquisition_date: '1987-06-01'
	};
	return { header: fields.map((f) => f.header), example: fields.map((f) => example[f.key] ?? '') };
}
