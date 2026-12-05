/**
 * Attachments: documents linked to an object, such as deeds of gift,
 * receipts, condition reports or letters. Kept apart from media: they are
 * never the primary image and are stored exactly as uploaded, as files on
 * the media volume with only their details in the database.
 *
 * PDFs get a first page preview image, made in the background with poppler
 * (pdftoppm) and sharp, and open in the built in viewer. Other types show an
 * icon and download. Attachments are Private by default; a Public attachment
 * on a Public object is offered on the website.
 */
import { and, asc, desc, eq, max, type SQL } from 'drizzle-orm';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { audit, diff } from './audit';
import { db, schema } from './db';
import { enqueue, QUEUE_ATTACHMENT_PREVIEW, registerHandler } from './jobs';
import { mediaPath } from './media';
import { getSetting } from './settings';

const run = promisify(execFile);
const a = schema.attachment;
/** Thrown when an attachment change breaks a rule; routes show its message to the person. */
export class AttachmentRuleError extends Error {}

/** File types that can be attached, by extension. Browsers report document types unreliably, so the extension decides. */
export const ATTACHMENT_TYPES: Record<string, { mime: string; label: string }> = {
	pdf: { mime: 'application/pdf', label: 'PDF' },
	doc: { mime: 'application/msword', label: 'Word' },
	docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', label: 'Word' },
	odt: { mime: 'application/vnd.oasis.opendocument.text', label: 'Document' },
	rtf: { mime: 'application/rtf', label: 'Document' },
	txt: { mime: 'text/plain', label: 'Text' },
	md: { mime: 'text/markdown', label: 'Text' },
	xls: { mime: 'application/vnd.ms-excel', label: 'Spreadsheet' },
	xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', label: 'Spreadsheet' },
	ods: { mime: 'application/vnd.oasis.opendocument.spreadsheet', label: 'Spreadsheet' },
	csv: { mime: 'text/csv', label: 'Spreadsheet' },
	ppt: { mime: 'application/vnd.ms-powerpoint', label: 'Slides' },
	pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', label: 'Slides' },
	odp: { mime: 'application/vnd.oasis.opendocument.presentation', label: 'Slides' },
	jpg: { mime: 'image/jpeg', label: 'Image' },
	jpeg: { mime: 'image/jpeg', label: 'Image' },
	png: { mime: 'image/png', label: 'Image' },
	tif: { mime: 'image/tiff', label: 'Image' },
	tiff: { mime: 'image/tiff', label: 'Image' }
};

export const ATTACHMENT_ACCEPT = Object.keys(ATTACHMENT_TYPES)
	.map((e) => `.${e}`)
	.join(',');

/** The file type name shown for an attachment, judged by its extension. */
export function typeLabel(filename: string) {
	return ATTACHMENT_TYPES[extname(filename).slice(1).toLowerCase()]?.label ?? 'File';
}

function titleFrom(filename: string) {
	return (
		filename
			.replace(/\.[^.]+$/, '')
			.replace(/[_]+/g, ' ')
			.trim()
			.slice(0, 200) || 'Untitled document'
	);
}

/** A document belongs to one object or one loan. */
type Owner = { objectId: number | null; loanId?: number | null };

async function writable(owner: Owner) {
	if (owner.loanId) {
		const [loan] = await db().select({ status: schema.loan.status }).from(schema.loan).where(eq(schema.loan.id, owner.loanId));
		if (!loan) throw new AttachmentRuleError('Loan not found.');
		if (loan.status === 'cancelled') throw new AttachmentRuleError('This loan was cancelled, so it is read only.');
		return;
	}
	const [obj] = owner.objectId
		? await db().select({ status: schema.object.status }).from(schema.object).where(eq(schema.object.id, owner.objectId))
		: [];
	if (!obj) throw new AttachmentRuleError('Object not found.');
	if (obj.status === 'deleted' || obj.status === 'exited') throw new AttachmentRuleError('This record is read only.');
}

/** Store uploaded documents as Private attachments of an object and queue their previews. */
export async function uploadAttachments(objectId: number, files: File[], userId: string) {
	return storeAttachments({ objectId }, files, userId);
}

/** Loan documents: agreements, condition reports, facility reports, insurance certificates. Always staff only. */
export async function uploadLoanDocuments(loanId: number, files: File[], userId: string) {
	return storeAttachments({ objectId: null, loanId }, files, userId);
}

async function storeAttachments(owner: Owner, files: File[], userId: string) {
	await writable(owner);
	const { uploadLimitMb } = await getSetting('regional');
	const real = files.filter((f) => f && f.size > 0);
	if (!real.length) throw new AttachmentRuleError('Choose at least one file.');
	for (const f of real) {
		const ext = extname(f.name).slice(1).toLowerCase();
		if (!ATTACHMENT_TYPES[ext])
			throw new AttachmentRuleError(`${f.name} is not a file type that can be attached. Use PDF, Word, spreadsheet, text or scanned images (JPEG, PNG, TIFF).`);
		if (f.size > uploadLimitMb * 1024 * 1024) throw new AttachmentRuleError(`${f.name} is larger than the ${uploadLimitMb} MB limit set in Settings.`);
	}
	const [{ top }] = await db()
		.select({ top: max(a.sortOrder) })
		.from(a)
		.where(owner.loanId ? eq(a.loanId, owner.loanId) : eq(a.objectId, owner.objectId!));
	let sort = (top ?? 0) + 10;
	const created: number[] = [];
	for (const f of real) {
		const ext = extname(f.name).slice(1).toLowerCase();
		const type = ATTACHMENT_TYPES[ext];
		const bytes = Buffer.from(await f.arrayBuffer());
		if (type.mime === 'application/pdf' && bytes.subarray(0, 5).toString('latin1') !== '%PDF-')
			throw new AttachmentRuleError(`${f.name} does not look like a PDF. It may be damaged.`);
		const checksum = createHash('sha256').update(bytes).digest('hex');
		const rel = join('attachments', checksum.slice(0, 2), checksum.slice(2, 4), `${checksum}.${ext}`);
		const abs = mediaPath(rel);
		await mkdir(dirname(abs), { recursive: true });
		if (!(await stat(abs).then(() => true).catch(() => false))) {
			await writeFile(abs + '.part', bytes);
			await rename(abs + '.part', abs);
		}
		const isPdf = type.mime === 'application/pdf';
		const [row] = await db()
			.insert(a)
			.values({
				objectId: owner.objectId,
				loanId: owner.loanId ?? null,
				title: titleFrom(f.name),
				originalFilename: f.name.slice(0, 255),
				path: rel,
				mime: type.mime,
				size: f.size,
				checksum,
				previewStatus: isPdf ? 'pending' : 'none',
				sortOrder: sort,
				createdBy: userId,
				updatedBy: userId
			})
			.returning({ id: a.id });
		sort += 10;
		created.push(row.id);
		await audit({ userId, table: 'attachment', recordId: row.id, action: 'create', changes: diff(null, { objectId: owner.objectId, loanId: owner.loanId ?? null, filename: f.name }) });
		if (isPdf) await queuePreview(row.id);
	}
	return created;
}

/**
 * Queue a first page preview for an attachment. Without the job queue it is made straight away in the background.
 */
export async function queuePreview(id: number) {
	await db().update(a).set({ previewStatus: 'pending' }).where(eq(a.id, id));
	const queued = await enqueue(QUEUE_ATTACHMENT_PREVIEW, { attachmentId: id }).catch(() => false);
	if (!queued) void makePreview(id).catch(() => {});
}

/** First page of a PDF as a WebP image (long edge 800 px), plus the page count. */
export async function makePreview(id: number) {
	const [row] = await db().select().from(a).where(eq(a.id, id));
	if (!row || row.mime !== 'application/pdf') return;
	const work = await mkdtemp(join(tmpdir(), 'cml-pdf-'));
	try {
		const src = mediaPath(row.path);
		let pages: number | null = null;
		try {
			const { stdout } = await run('pdfinfo', [src], { timeout: 30_000 });
			pages = Number(/^Pages:\s+(\d+)/m.exec(stdout)?.[1]) || null;
		} catch {
			// Page count is a nice to have.
		}
		await run('pdftoppm', ['-f', '1', '-l', '1', '-png', '-scale-to', '1200', '-singlefile', src, join(work, 'page')], { timeout: 60_000 });
		const png = await readFile(join(work, 'page.png'));
		const webp = await sharp(png).resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).webp({ quality: 80 }).toBuffer();
		const rel = join('attachment-previews', String(row.id), 'page1.webp');
		await mkdir(dirname(mediaPath(rel)), { recursive: true });
		// Written beside and renamed, so a published website build that links to the old file keeps it.
		await writeFile(mediaPath(rel) + '.part', webp);
		await rename(mediaPath(rel) + '.part', mediaPath(rel));
		await db().update(a).set({ previewPath: rel, previewStatus: 'ready', pageCount: pages }).where(eq(a.id, id));
	} catch (err) {
		await db().update(a).set({ previewStatus: 'failed', pageCount: null }).where(eq(a.id, id));
		throw err;
	} finally {
		await rm(work, { recursive: true, force: true });
	}
}

registerHandler(QUEUE_ATTACHMENT_PREVIEW, ({ attachmentId }) => makePreview(attachmentId));

/** On start up: make previews left pending (for example after a restart). */
export async function sweepPendingPreviews() {
	const rows = await db()
		.select({ id: a.id })
		.from(a)
		.where(and(eq(a.previewStatus, 'pending'), eq(a.active, true)))
		.limit(5000);
	for (const r of rows) await enqueue(QUEUE_ATTACHMENT_PREVIEW, { attachmentId: r.id }).catch(() => {});
	return rows.length;
}

async function getRow(id: number) {
	const [row] = await db().select().from(a).where(eq(a.id, id));
	if (!row) throw new AttachmentRuleError('Attachment not found.');
	return row;
}

/** Change an attachment's title, description and visibility, and record the change history. */
export async function updateAttachment(
	id: number,
	patch: { title: string; description: string | null; visibility: 'public' | 'private' | 'restricted'; restrictedReasonId: number | null },
	userId: string
) {
	const row = await getRow(id);
	await writable(row);
	const title = patch.title.trim();
	if (!title) throw new AttachmentRuleError('Give the document a title.');
	if (row.loanId) patch = { ...patch, visibility: 'private', restrictedReasonId: null };
	if (patch.visibility === 'restricted' && !patch.restrictedReasonId) throw new AttachmentRuleError('Choose a reason for Restricted.');
	const next = {
		title: title.slice(0, 200),
		description: patch.description?.trim().slice(0, 2000) || null,
		visibility: patch.visibility,
		restrictedReasonId: patch.visibility === 'restricted' ? patch.restrictedReasonId : null
	};
	const before = Object.fromEntries(Object.keys(next).map((k) => [k, (row as Record<string, unknown>)[k]]));
	const changes = diff(before, next);
	if (!Object.keys(changes).length) return;
	await db().update(a).set({ ...next, updatedBy: userId, updatedAt: new Date() }).where(eq(a.id, id));
	await audit({ userId, table: 'attachment', recordId: id, action: 'update', changes });
}

/** Retire or restore an attachment (logical delete). */
export async function setAttachmentActive(id: number, active: boolean, userId: string) {
	const row = await getRow(id);
	await writable(row);
	await db().update(a).set({ active, updatedBy: userId, updatedAt: new Date() }).where(eq(a.id, id));
	await audit({ userId, table: 'attachment', recordId: id, action: active ? 'restore' : 'retire', changes: { active: { before: !active, after: active } } });
}

/** Attachments of one object, newest first; retired ones only when asked. */
export async function attachmentsForObject(objectId: number, includeRetired = false) {
	return listFor(eq(a.objectId, objectId), includeRetired);
}

/** Attachments of one loan, newest first; retired ones only when asked. */
export async function attachmentsForLoan(loanId: number, includeRetired = false) {
	return listFor(eq(a.loanId, loanId), includeRetired);
}

async function listFor(owner: SQL, includeRetired: boolean) {
	return db()
		.select({
			id: a.id,
			title: a.title,
			description: a.description,
			originalFilename: a.originalFilename,
			mime: a.mime,
			size: a.size,
			previewStatus: a.previewStatus,
			pageCount: a.pageCount,
			visibility: a.visibility,
			restrictedReasonId: a.restrictedReasonId,
			active: a.active,
			createdAt: a.createdAt,
			createdByFirst: schema.user.firstName,
			createdByLast: schema.user.lastName
		})
		.from(a)
		.leftJoin(schema.user, eq(schema.user.id, a.createdBy))
		.where(includeRetired ? owner : and(owner, eq(a.active, true)))
		.orderBy(desc(a.active), asc(a.sortOrder), asc(a.id));
}

/** File to send: the document itself, or its first page preview. */
export async function attachmentFile(id: number, which: 'file' | 'preview') {
	const row = await getRow(id);
	if (which === 'preview') {
		if (!row.previewPath || row.previewStatus !== 'ready') return null;
		return { path: mediaPath(row.previewPath), type: 'image/webp', etag: `${row.checksum}-p1`, filename: null as string | null, mime: 'image/webp' };
	}
	return { path: mediaPath(row.path), type: row.mime, etag: row.checksum, filename: row.originalFilename, mime: row.mime };
}
