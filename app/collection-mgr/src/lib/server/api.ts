/**
 * The open API (read only, /api/v1). Off until an Admin turns it on in
 * Settings, Open API; while off every route answers 404.
 *
 * Like the website, it reads only the public views (public_object,
 * public_media, public_story, public_attachment, public_collection_group,
 * public_location, public_user_field), so Private and Restricted records, valuations, contact
 * details and staff notes can never be returned. Files are served through the
 * same views: an image or document that is not public is simply not found.
 *
 * Requests are limited per minute (per address, or per key) and keys are
 * optional unless Settings, Open API says they are required.
 *
 * Besides its own JSON, the API speaks two standards: IIIF Presentation 3.0 manifests for
 * image viewers, and Simple Dublin Core records (JSON-LD or oai_dc XML, mapped in
 * dublin-core.ts) for library and archive tools.
 */
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname } from 'node:path';
import { Readable } from 'node:stream';
import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';
import { describeSize, type Units } from '#lib/units.ts';
import type { UserFieldRecord } from '#lib/user-fields.ts';
import { typeLabel } from './attachments';
import { audit } from './audit';
import { db, schema } from './db';
import { mediaPath } from './media';
import { publicMarkdown } from './markdown';
import { getSettings } from './settings';
import { publicUserFields, type PublicUserField } from './user-fields';
import { cached, countCacheSeconds } from './cache';
import { dublinCoreJson, dublinCoreListXml, dublinCoreRecord, dublinCoreXml, type DcFormat, type DcSource } from './dublin-core';

type Row = Record<string, unknown>;
const s = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));
const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const iso = (v: unknown) => (v ? new Date(String(v)).toISOString() : null);

const IMAGE_MIME: Record<string, string> = { webp: 'image/webp', jpeg: 'image/jpeg', jpg: 'image/jpeg', avif: 'image/avif', png: 'image/png' };

export const API_VERSION = '1.1.0';
export const MAX_PAGE_SIZE = 100;

const CORS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Methods': 'GET, OPTIONS',
	'Access-Control-Allow-Headers': 'X-API-Key, Content-Type',
	'Access-Control-Expose-Headers': 'X-RateLimit-Limit, X-RateLimit-Remaining, Retry-After'
};

/** A JSON answer from the open API, with CORS and cache headers. */
export function apiJson(data: unknown, status = 200, extra: Record<string, string> = {}) {
	return new Response(JSON.stringify(data, null, 2), {
		status,
		// Links in the answer use the address the request came to, so a shared cache must keep
		// one copy per address (security review L1, the Team, 5 December 2026).
		headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': status === 200 ? 'public, max-age=60' : 'no-store', Vary: 'Host, X-Forwarded-Host', ...CORS, ...extra }
	});
}

/** An XML answer from the open API, with the same CORS and cache headers as JSON. */
export function apiXml(text: string, extra: Record<string, string> = {}) {
	return new Response(text, {
		headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=60', Vary: 'Host, X-Forwarded-Host, Accept', ...CORS, ...extra }
	});
}

/** A JSON error answer from the open API, in the form `{ error: { status, message } }`. */
export function apiError(status: number, message: string, extra: Record<string, string> = {}) {
	return apiJson({ error: { status, message } }, status, extra);
}

/** The answer to a CORS preflight (OPTIONS) request. */
export function apiOptions() {
	return new Response(null, { status: 204, headers: { ...CORS, 'Access-Control-Max-Age': '86400' } });
}

// ---------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------

const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

/** Create an open API key. Only its hash is stored, so the returned key is shown once and never again. */
export async function createApiKey(name: string, note: string | null, userId: string) {
	const key = `cml_${randomBytes(24).toString('base64url')}`;
	const [row] = await db()
		.insert(schema.apiKey)
		.values({ name, note, prefix: key.slice(0, 10), keyHash: hashKey(key), createdBy: userId })
		.returning({ id: schema.apiKey.id });
	await audit({ userId, table: 'api_key', recordId: row.id, action: 'create', note: name });
	return { id: row.id, key };
}

/** Revoke an open API key. The row stays (logical delete) so the change history keeps it. */
export async function revokeApiKey(id: number, userId: string) {
	const [row] = await db()
		.update(schema.apiKey)
		.set({ active: false, revokedAt: new Date(), revokedBy: userId })
		.where(and(eq(schema.apiKey.id, id), eq(schema.apiKey.active, true)))
		.returning({ id: schema.apiKey.id, name: schema.apiKey.name });
	if (row) await audit({ userId, table: 'api_key', recordId: id, action: 'revoke', note: row.name });
	return !!row;
}

/** Every open API key, active ones first. */
export async function listApiKeys() {
	return db().select().from(schema.apiKey).orderBy(desc(schema.apiKey.active), desc(schema.apiKey.id));
}

// ---------------------------------------------------------------------------
// Rate limits (in memory, one minute windows)
// ---------------------------------------------------------------------------

const windows = new Map<string, { start: number; count: number }>();
let lastSweep = 0;

/**
 * Take one request from the per minute allowance for a key or address. Returns false when the limit is used up.
 * Kept in memory, so limits reset when the app restarts; that is fine for one container.
 * TODO(debt): one shared limiter backed by PostgreSQL (like sign-in-limits.ts) would survive
 * restarts and replace this one (docs/SECURITY-REVIEW.md, Technical debt 3).
 */
export function takeToken(id: string, limit: number, now = Date.now()) {
	if (now - lastSweep > 60_000) {
		for (const [k, w] of windows) if (now - w.start >= 60_000) windows.delete(k);
		lastSweep = now;
	}
	let w = windows.get(id);
	if (!w || now - w.start >= 60_000) {
		w = { start: now, count: 0 };
		windows.set(id, w);
	}
	w.count++;
	return { ok: w.count <= limit, remaining: Math.max(0, limit - w.count), retryAfter: Math.ceil((w.start + 60_000 - now) / 1000) };
}

/**
 * Check the API is on, the key (if any) and the rate limit. Returns a Response
 * to send instead when the request may not go ahead.
 */
export async function apiGate(event: RequestEvent): Promise<{ response: Response } | { headers: Record<string, string> }> {
	const { features, api } = await getSettings('features', 'api');
	if (!features.openApi) return { response: apiError(404, 'Not found') };
	// Header only: a key in the address would end up in logs and browser history (security review L3).
	const key = event.request.headers.get('x-api-key');
	let bucket: string;
	let limit: number;
	if (key) {
		const [row] = await db().select({ id: schema.apiKey.id, active: schema.apiKey.active }).from(schema.apiKey).where(eq(schema.apiKey.keyHash, hashKey(key)));
		if (!row || !row.active) return { response: apiError(401, 'This API key is not valid or has been revoked.') };
		bucket = `key:${row.id}`;
		limit = api.keyPerMinute;
		void db()
			.update(schema.apiKey)
			.set({ requestCount: sql`${schema.apiKey.requestCount} + 1`, lastUsedAt: new Date() })
			.where(eq(schema.apiKey.id, row.id))
			.catch(() => {});
	} else {
		if (api.requireKey) return { response: apiError(401, 'This API needs a key. Send it in the X-API-Key header. Ask the collection for one.') };
		let ip = 'unknown';
		try {
			ip = event.getClientAddress();
		} catch {
			// no address available
		}
		bucket = `ip:${ip}`;
		limit = api.perMinute;
	}
	const t = takeToken(bucket, limit);
	const headers = { 'X-RateLimit-Limit': String(limit), 'X-RateLimit-Remaining': String(t.remaining) };
	if (!t.ok) return { response: apiError(429, `Too many requests. The limit is ${limit} a minute; try again in ${t.retryAfter} seconds.`, { ...headers, 'Retry-After': String(t.retryAfter) }) };
	return { headers };
}

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

interface Ctx {
	origin: string;
	units: Units;
	allowOriginal: boolean;
	textRights: { label: string; code: string | null; url: string | null } | null;
	websiteBase: string | null;
	showDisplayLocation: boolean;
	/** User fields switched on for the open API, from the public view. */
	fields: PublicUserField[];
}

async function context(origin: string): Promise<Ctx> {
	const [{ regional, mediaSizes, licensing, website, features, site }, fieldDefs] = await Promise.all([
		getSettings('regional', 'mediaSizes', 'licensing', 'website', 'features', 'site'),
		publicUserFields()
	]);
	let textRights: Ctx['textRights'] = null;
	if (licensing.objectTextRightsId) {
		const [r] = await db().select().from(schema.rights).where(eq(schema.rights.id, licensing.objectTextRightsId));
		if (r) textRights = { label: r.label, code: r.licenceCode, url: r.url };
	}
	const live = features.publicWebsite && site.currentBuildId !== null;
	return {
		origin,
		units: regional.units as Units,
		allowOriginal: mediaSizes.allowPublicOriginal,
		textRights,
		websiteBase: live ? (website.siteUrl || origin).replace(/\/+$/, '') : null,
		showDisplayLocation: website.showDisplayLocation,
		fields: fieldDefs.filter((f) => f.showInApi)
	};
}

/**
 * User field values for the API, in field order: code, name, data type, page section and the
 * stored value (dates YYYY-MM-DD, numbers as numbers, Yes/No as true).
 */
function apiFields(c: Ctx, record: UserFieldRecord, values: unknown) {
	const v = (values ?? {}) as Record<string, string | number | boolean>;
	return c.fields
		.filter((f) => f.recordType === record && v[f.code] !== undefined && v[f.code] !== null && v[f.code] !== '')
		.map((f) => ({ id: f.code, label: f.name, type: f.dataType, section: f.section, value: v[f.code] }));
}

function image(m: Row, c: Ctx) {
	const id = Number(m.id);
	const der = (m.derivatives ?? {}) as Record<string, { width?: number; height?: number; format?: string }>;
	const url = (size: string) => `${c.origin}/api/v1/media/${id}/${size}`;
	return {
		id,
		primary: Boolean(m.is_primary),
		alt: s(m.alt_text) ?? '',
		caption: s(m.caption),
		width: n(m.width),
		height: n(m.height),
		urls: {
			thumb: url('thumb'),
			medium: url('medium'),
			large: url('large'),
			...(c.allowOriginal ? { original: url('original') } : {})
		},
		sizes: Object.fromEntries(Object.entries(der).map(([k, v]) => [k, { width: v.width ?? null, height: v.height ?? null, mime: IMAGE_MIME[v.format ?? ''] ?? 'image/webp' }])) as Record<string, { width: number | null; height: number | null; mime: string }>,
		rights: m.rights_label ? { label: String(m.rights_label), code: s(m.rights_code), url: s(m.rights_url), holder: s(m.rights_holder) } : null
	};
}

function summary(r: Row, primary: Row | undefined, c: Ctx) {
	const number = String(r.object_number);
	return {
		number,
		accessionNumber: s(r.accession_number),
		title: String(r.title),
		objectType: s(r.object_type),
		maker: s(r.maker),
		dateMade: s(r.date_made),
		yearFrom: n(r.date_made_from),
		yearTo: n(r.date_made_to),
		thumbnail: primary ? `${c.origin}/api/v1/media/${Number(primary.id)}/thumb` : null,
		updatedAt: iso(r.updated_at),
		links: {
			self: `${c.origin}/api/v1/objects/${encodeURIComponent(number)}`,
			iiifManifest: primary ? `${c.origin}/api/v1/iiif/${encodeURIComponent(number)}/manifest` : null,
			dublinCore: `${c.origin}/api/v1/dublin-core/${encodeURIComponent(number)}`,
			website: c.websiteBase ? `${c.websiteBase}/objects/${encodeURIComponent(number)}/` : null
		}
	};
}

export interface ObjectQuery {
	q?: string | null;
	type?: string | null;
	maker?: string | null;
	collection?: number | null;
	hasImages?: boolean;
	updatedSince?: string | null;
	sort?: 'accession' | 'updated' | 'title';
	page?: number;
	pageSize?: number;
}

/**
 * Read and check the Objects list query (search, filters, paging). Returns the query, or a plain language error message.
 */
export function parseObjectQuery(url: URL): ObjectQuery | string {
	const p = url.searchParams;
	const page = p.get('page') ? Number(p.get('page')) : 1;
	const pageSize = p.get('pageSize') ? Number(p.get('pageSize')) : 20;
	if (!Number.isInteger(page) || page < 1) return 'page must be a whole number from 1.';
	if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) return `pageSize must be between 1 and ${MAX_PAGE_SIZE}.`;
	const collection = p.get('collection') ? Number(p.get('collection')) : null;
	if (collection !== null && !Number.isInteger(collection)) return 'collection must be a collection id.';
	const updatedSince = p.get('updatedSince');
	if (updatedSince && Number.isNaN(Date.parse(updatedSince))) return 'updatedSince must be a date, for example 2026-12-01 or 2026-12-01T10:00:00Z.';
	const sort = p.get('sort') ?? 'accession';
	if (!['accession', 'updated', 'title'].includes(sort)) return 'sort must be accession, updated or title.';
	const hasImages = p.get('hasImages');
	if (hasImages && !['true', 'false'].includes(hasImages)) return 'hasImages must be true or false.';
	return {
		q: p.get('q')?.trim().slice(0, 200) || null,
		type: p.get('type')?.trim().slice(0, 200) || null,
		maker: p.get('maker')?.trim().slice(0, 200) || null,
		collection,
		hasImages: hasImages === 'true',
		updatedSince,
		sort: sort as ObjectQuery['sort'],
		page,
		pageSize
	};
}

const like = (v: string) => `%${v.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * Objects that might match a keyword: the search text, the object type or a material.
 * Together these are a superset of the public matches, so the exact public test still runs
 * after it. The pick lists are tiny, so their matching ids are found first and only the arms
 * that can match are added, each with an index the planner can see. A phrase can run across
 * two material names (they are joined with spaces), so then any object with a material
 * containing its first word is also a candidate.
 */
async function searchCandidates(term: string): Promise<SQL> {
	const q = like(term);
	const first = term.trim().split(/\s+/)[0];
	const l = schema.lookup;
	const picks = await db()
		.select({ id: l.id, list: l.list })
		.from(l)
		.where(
			sql`(${l.list} = 'object_type' AND ${l.label} ILIKE ${q}) OR (${l.list} = 'material' AND (${l.label} ILIKE ${q} OR ${first !== term.trim()} AND ${l.label} ILIKE ${like(first)}))`
		);
	const ids = (list: string) => picks.filter((p) => p.list === list).map((p) => sql`${p.id}`);
	const types = ids('object_type');
	const materials = ids('material');
	const arms = [sql`SELECT x.id FROM ${schema.object} x WHERE x.search_text ILIKE ${q}`];
	if (types.length) arms.push(sql`SELECT x.id FROM ${schema.object} x WHERE x.object_type_id IN (${sql.join(types, sql`, `)})`);
	if (materials.length) arms.push(sql`SELECT x.id FROM ${schema.object} x WHERE x.material_ids && ARRAY[${sql.join(materials, sql`, `)}]::integer[]`);
	return sql`o.id = ANY (ARRAY(${sql.join(arms, sql` UNION `)}))`;
}

/**
 * One page of Public object rows matching a query, with the total and page count. Shared by
 * the JSON objects list and the Dublin Core list so both search and page the same way.
 */
async function findObjects(query: ObjectQuery) {
	const where: SQL[] = [sql`true`];
	if (query.q) {
		const q = like(query.q);
		// Find candidates through the trigram index on object.search_text (and the type and
		// material pick lists), then test only the public fields below. search_text also holds
		// private fields, so it narrows the search but never decides a match on its own.
		// Trigrams cannot narrow one or two letters, so short terms skip the candidate step.
		if (query.q.trim().length >= 3) where.push(await searchCandidates(query.q));
		where.push(
			sql`(o.title ILIKE ${q} OR o.description ILIKE ${q} OR o.maker ILIKE ${q} OR o.accession_number ILIKE ${q} OR o.object_number ILIKE ${q} OR o.object_type ILIKE ${q} OR array_to_string(o.subject_tags, ' ') ILIKE ${q} OR array_to_string(o.materials, ' ') ILIKE ${q})`
		);
	}
	if (query.type) where.push(sql`lower(o.object_type) = lower(${query.type})`);
	if (query.maker) where.push(sql`o.maker ILIKE ${like(query.maker)}`);
	if (query.collection) where.push(sql`o.collection_group_id = ${query.collection}`);
	if (query.hasImages) where.push(sql`EXISTS (SELECT 1 FROM public_media pm WHERE pm.object_id = o.id)`);
	if (query.updatedSince) where.push(sql`o.updated_at >= ${new Date(query.updatedSince).toISOString()}::timestamptz`);
	const cond = sql.join(where, sql` AND `);
	const order =
		query.sort === 'updated' ? sql`o.updated_at DESC, o.object_number` : query.sort === 'title' ? sql`lower(o.title), o.object_number` : sql`o.accession_sort_key NULLS LAST, o.object_number`;
	const pageSize = query.pageSize ?? 20;
	const page = query.page ?? 1;
	// Counting every match is the slow part on a large collection, so totals are reused for
	// the time set in Settings, Defaults (a minute at install). The rows themselves are always read live.
	const { page: _p, pageSize: _s, sort: _o, ...filters } = query;
	const total = await cached(`api:objects:${JSON.stringify(filters)}`, async () => {
		const [r] = (await db().execute(sql`SELECT count(*)::int AS total FROM public_object o WHERE ${cond}`)) as unknown as { total: number }[];
		return r.total;
	}, await countCacheSeconds());
	const rows = (await db().execute(sql`SELECT * FROM public_object o WHERE ${cond} ORDER BY ${order} LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`)) as unknown as Row[];
	return { total, rows, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

/** The primary public image of each object, by object id (one query for the whole page). */
async function primaryImages(ids: number[]) {
	const rows = ids.length
		? ((await db().execute(
				sql`SELECT DISTINCT ON (object_id) id, object_id FROM public_media WHERE object_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) ORDER BY object_id, is_primary DESC, sort_order, id`
			)) as unknown as Row[])
		: [];
	return new Map(rows.map((p) => [Number(p.object_id), p]));
}

/** Previous and next page addresses for a list, keeping the query and any extra parameters. */
function pageLinks(path: string, query: ObjectQuery, page: number, pages: number, extra: Record<string, string> = {}) {
	const link = (pg: number) => {
		const u = new URL(path);
		for (const [k, v] of Object.entries({ ...query, page: pg })) if (v !== null && v !== undefined && v !== false && !(k === 'sort' && v === 'accession') && !(k === 'pageSize' && v === 20)) u.searchParams.set(k, String(v));
		for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
		return u.toString();
	};
	return { self: link(page), next: page < pages ? link(page + 1) : null, prev: page > 1 ? link(page - 1) : null };
}

/** One page of Public objects for the open API, read through the public views only. */
export async function listObjects(query: ObjectQuery, origin: string) {
	const c = await context(origin);
	const { total, rows, page, pageSize, pages } = await findObjects(query);
	const byObject = await primaryImages(rows.map((r) => Number(r.id)));
	return {
		total,
		page,
		pageSize,
		pages,
		links: pageLinks(`${origin}/api/v1/objects`, query, page, pages),
		items: rows.map((r) => summary(r, byObject.get(Number(r.id)), c))
	};
}

/** One Public object by object number for the open API, or null when it is not Public. */
export async function getObject(number: string, origin: string) {
	const [r] = (await db().execute(sql`SELECT * FROM public_object WHERE object_number = ${number}`)) as unknown as Row[];
	if (!r) return null;
	const c = await context(origin);
	const id = Number(r.id);
	const [media, stories, attachments, parts, parentRows, groupRows] = (await Promise.all([
		db().execute(sql`SELECT * FROM public_media WHERE object_id = ${id} ORDER BY is_primary DESC, sort_order, id`),
		db().execute(sql`SELECT * FROM public_story WHERE object_id = ${id} ORDER BY sort_order, id`),
		db().execute(sql`SELECT * FROM public_attachment WHERE object_id = ${id} ORDER BY sort_order, id`),
		db().execute(sql`SELECT object_number FROM public_object WHERE parent_id = ${id} ORDER BY accession_sort_key NULLS LAST, object_number`),
		r.parent_id ? db().execute(sql`SELECT object_number FROM public_object WHERE id = ${Number(r.parent_id)}`) : Promise.resolve([]),
		r.collection_group_id ? db().execute(sql`SELECT id, name FROM public_collection_group WHERE id = ${Number(r.collection_group_id)}`) : Promise.resolve([])
	])) as unknown as Row[][];
	const base = summary(r, media[0], c);
	const objUrl = (num: string) => `${c.origin}/api/v1/objects/${encodeURIComponent(num)}`;
	return {
		...base,
		description: s(r.description),
		materials: (r.materials as string[]) ?? [],
		tags: (r.subject_tags as string[]) ?? [],
		dimensions: {
			heightMm: n(r.height_mm),
			widthMm: n(r.width_mm),
			depthMm: n(r.depth_mm),
			weightG: n(r.weight_g),
			display: describeSize({ heightMm: n(r.height_mm), widthMm: n(r.width_mm), depthMm: n(r.depth_mm), weightG: n(r.weight_g) }, c.units) || null,
			note: s(r.dimensions_note)
		},
		creditLine: s(r.credit_line),
		inscription: s(r.inscription),
		parent: parentRows[0] ? { number: String(parentRows[0].object_number), link: objUrl(String(parentRows[0].object_number)) } : null,
		parts: parts.map((p) => ({ number: String(p.object_number), link: objUrl(String(p.object_number)) })),
		collection: groupRows[0] ? { id: Number(groupRows[0].id), name: String(groupRows[0].name) } : null,
		onDisplayAt: c.showDisplayLocation ? s(r.display_location_name) : null,
		customFields: apiFields(c, 'object', r.api_fields),
		textRights: c.textRights,
		accessionedAt: iso(r.accessioned_at),
		images: media.map((m) => image(m, c)),
		stories: stories.map((st) => ({
			id: Number(st.id),
			title: String(st.title),
			storyteller: s(st.storyteller),
			markdown: String(st.body ?? ''),
			html: publicMarkdown(String(st.body ?? '')),
			imageId: n(st.featured_media_id),
			customFields: apiFields(c, 'story', st.api_fields),
			createdAt: iso(st.created_at),
			updatedAt: iso(st.updated_at)
		})),
		attachments: attachments.map((a) => ({
			id: Number(a.id),
			title: String(a.title),
			description: s(a.description),
			filename: String(a.original_filename),
			type: typeLabel(String(a.original_filename)),
			mime: String(a.mime),
			size: Number(a.size),
			pages: n(a.page_count),
			url: `${c.origin}/api/v1/attachments/${Number(a.id)}`,
			previewUrl: a.preview_path ? `${c.origin}/api/v1/attachments/${Number(a.id)}/preview` : null
		}))
	};
}

/** Public collection groups with how many Public objects each holds. */
export async function listCollections(origin: string) {
	const [rows, counts, c] = await Promise.all([
		db().execute(sql`SELECT g.id, g.name, g.description, g.updated_at, g.api_fields FROM public_collection_group g ORDER BY g.name`) as unknown as Promise<Row[]>,
		// Object counts per collection are reused for a while (Settings, Defaults); the list of collections is live.
		cached('api:collection-counts', async () => {
			const r = (await db().execute(
				sql`SELECT collection_group_id AS id, count(*)::int AS n FROM public_object WHERE collection_group_id IS NOT NULL GROUP BY collection_group_id`
			)) as unknown as Row[];
			return Object.fromEntries(r.map((x) => [Number(x.id), Number(x.n)])) as Record<number, number>;
		}, await countCacheSeconds()),
		context(origin)
	]);
	return {
		items: rows.map((g) => ({
			id: Number(g.id),
			name: String(g.name),
			description: s(g.description),
			customFields: apiFields(c, 'collection', g.api_fields),
			objectCount: counts[Number(g.id)] ?? 0,
			updatedAt: iso(g.updated_at),
			links: { objects: `${origin}/api/v1/objects?collection=${Number(g.id)}` }
		}))
	};
}

/** Public locations with how many Public objects each holds. */
export async function listLocations() {
	const [rows, counts] = await Promise.all([
		db().execute(sql`SELECT l.id, l.name, l.kind FROM public_location l ORDER BY l.name`) as unknown as Promise<Row[]>,
		// One count over the public set (not one per location), reused like the totals.
		cached('api:location-counts', async () => {
			const r = (await db().execute(
				sql`SELECT display_location_id AS id, count(*)::int AS n FROM public_object WHERE display_location_id IS NOT NULL GROUP BY display_location_id`
			)) as unknown as Row[];
			return Object.fromEntries(r.map((x) => [Number(x.id), Number(x.n)])) as Record<number, number>;
		}, await countCacheSeconds())
	]);
	return { items: rows.map((l) => ({ id: Number(l.id), name: String(l.name), kind: s(l.kind), objectCount: counts[Number(l.id)] ?? 0 })) };
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------


async function sendFile(path: string, type: string, headers: Record<string, string>) {
	const info = await stat(path).catch(() => null);
	if (!info) return apiError(404, 'Not found');
	return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, {
		headers: { 'Content-Type': type, 'Content-Length': String(info.size), 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff', ...CORS, ...headers }
	});
}

/** An image size (or the original, when Settings allow it), only for public images. */
export async function publicImage(id: number, size: string, headers: Record<string, string>) {
	const [m] = (await db().execute(sql`SELECT derivatives, original_path, mime FROM public_media WHERE id = ${id}`)) as unknown as Row[];
	if (!m) return apiError(404, 'Not found');
	if (size === 'original') {
		const { mediaSizes } = await getSettings('mediaSizes');
		if (!mediaSizes.allowPublicOriginal) return apiError(404, 'Original files are not shared by this collection.');
		return sendFile(mediaPath(String(m.original_path)), String(m.mime), headers);
	}
	const d = ((m.derivatives ?? {}) as Record<string, { path: string; format: string }>)[size];
	if (!d) return apiError(404, 'Not found');
	return sendFile(mediaPath(d.path), IMAGE_MIME[d.format] ?? IMAGE_MIME[extname(d.path).slice(1)] ?? 'application/octet-stream', headers);
}

/** A public attachment, or its first page preview. */
export async function publicAttachment(id: number, preview: boolean, headers: Record<string, string>) {
	const [a] = (await db().execute(sql`SELECT path, mime, original_filename, preview_path FROM public_attachment WHERE id = ${id}`)) as unknown as Row[];
	if (!a) return apiError(404, 'Not found');
	if (preview) {
		if (!a.preview_path) return apiError(404, 'This document has no preview.');
		return sendFile(mediaPath(String(a.preview_path)), 'image/webp', headers);
	}
	// Documents always download, so nothing uploaded can run in the browser.
	return sendFile(mediaPath(String(a.path)), String(a.mime), {
		...headers,
		'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(String(a.original_filename))}`,
		'Content-Security-Policy': 'sandbox'
	});
}

/** Run an API handler behind the gate, adding rate limit headers and catching errors. */
export async function apiRoute(event: RequestEvent, fn: (headers: Record<string, string>) => Promise<Response>): Promise<Response> {
	const gate = await apiGate(event);
	if ('response' in gate) return gate.response;
	try {
		const res = await fn(gate.headers);
		for (const [k, v] of Object.entries(gate.headers)) res.headers.set(k, v);
		return res;
	} catch (e) {
		console.error('[api]', e);
		return apiError(500, 'Something went wrong on the server.');
	}
}

// ---------------------------------------------------------------------------
// IIIF Presentation API 3.0 (static images, no image server)
// ---------------------------------------------------------------------------

const IIIF_CONTEXT = 'http://iiif.io/api/presentation/3/context.json';
/** IIIF only accepts Creative Commons and RightsStatements.org addresses in "rights". */
const IIIF_RIGHTS = /^https?:\/\/(creativecommons\.org\/(licenses|publicdomain)\/|rightsstatements\.org\/vocab\/)/;
const lang = (v: string) => ({ en: [v] });

/** A IIIF manifest for one public object, with one canvas per public image. */
export async function iiifManifest(number: string, origin: string) {
	const obj = await getObject(number, origin);
	if (!obj) return null;
	const { branding } = await getSettings('branding');
	const base = `${origin}/api/v1/iiif/${encodeURIComponent(number)}`;
	const meta: [string, string | null][] = [
		['Object number', obj.number],
		['Accession number', obj.accessionNumber],
		['Object type', obj.objectType],
		['Maker', obj.maker],
		['Date made', obj.dateMade],
		['Materials', obj.materials.join(', ') || null],
		['Dimensions', obj.dimensions.display],
		['Credit line', obj.creditLine],
		...obj.customFields.map((f): [string, string] => [f.label, f.type === 'boolean' ? (f.value === true ? 'Yes' : 'No') : String(f.value)])
	];
	// The manifest carries the licence for the object text; each canvas carries its own image licence.
	const rights = obj.textRights?.url && IIIF_RIGHTS.test(obj.textRights.url) ? obj.textRights.url : null;
	const primary = obj.images[0];
	return {
		'@context': IIIF_CONTEXT,
		id: `${base}/manifest`,
		type: 'Manifest',
		label: lang(obj.title),
		...(obj.description ? { summary: lang(obj.description) } : {}),
		metadata: meta.filter(([, v]) => v).map(([k, v]) => ({ label: lang(k), value: lang(v!) })),
		requiredStatement: { label: lang('Attribution'), value: lang(obj.creditLine ? `${branding.orgName}. ${obj.creditLine}` : branding.orgName) },
		...(rights ? { rights } : {}),
		...(primary ? { thumbnail: [{ id: primary.urls.thumb, type: 'Image', format: primary.sizes.thumb?.mime ?? 'image/webp', width: primary.sizes.thumb?.width ?? undefined, height: primary.sizes.thumb?.height ?? undefined }] } : {}),
		...(obj.links.website ? { homepage: [{ id: obj.links.website, type: 'Text', label: lang(obj.title), format: 'text/html' }] } : {}),
		seeAlso: [{ id: obj.links.self, type: 'Dataset', format: 'application/json', label: lang('Object data (JSON)') }],
		provider: [{ id: origin, type: 'Agent', label: lang(branding.orgName) }],
		items: obj.images.map((img, i) => {
			const canvas = `${base}/canvas/${img.id}`;
			const w = img.sizes.large?.width ?? img.width ?? 1000;
			const h = img.sizes.large?.height ?? img.height ?? 1000;
			return {
				id: canvas,
				type: 'Canvas',
				label: lang(img.caption || `Image ${i + 1}`),
				width: w,
				height: h,
				...(img.rights?.url && IIIF_RIGHTS.test(img.rights.url) ? { rights: img.rights.url } : {}),
				...(img.rights ? { requiredStatement: { label: lang('Image rights'), value: lang([img.rights.label, img.rights.holder].filter(Boolean).join(', ')) } } : {}),
				thumbnail: [{ id: img.urls.thumb, type: 'Image', format: img.sizes.thumb?.mime ?? 'image/webp' }],
				items: [
					{
						id: `${canvas}/page`,
						type: 'AnnotationPage',
						items: [
							{
								id: `${canvas}/page/image`,
								type: 'Annotation',
								motivation: 'painting',
								body: { id: img.urls.large, type: 'Image', format: img.sizes.large?.mime ?? 'image/webp', width: w, height: h },
								target: canvas
							}
						]
					}
				]
			};
		})
	};
}

/** A IIIF collection listing a manifest for every public object that has images. */
export async function iiifCollection(origin: string) {
	const { branding } = await getSettings('branding');
	const rows = (await db().execute(
		sql`SELECT o.object_number, o.title FROM public_object o WHERE EXISTS (SELECT 1 FROM public_media pm WHERE pm.object_id = o.id) ORDER BY o.accession_sort_key NULLS LAST, o.object_number`
	)) as unknown as Row[];
	return {
		'@context': IIIF_CONTEXT,
		id: `${origin}/api/v1/iiif/collection`,
		type: 'Collection',
		label: lang(branding.orgName),
		items: rows.map((r) => ({ id: `${origin}/api/v1/iiif/${encodeURIComponent(String(r.object_number))}/manifest`, type: 'Manifest', label: lang(String(r.title)) }))
	};
}

// ---------------------------------------------------------------------------
// Dublin Core (Simple Dublin Core as JSON-LD or oai_dc XML; mapping in dublin-core.ts)
// ---------------------------------------------------------------------------

const objectApiUrl = (origin: string, num: string) => `${origin}/api/v1/objects/${encodeURIComponent(num)}`;

/** One Public object as a Dublin Core answer in the asked for format, or null when it is not Public. */
export async function dublinCoreObject(number: string, origin: string, format: DcFormat) {
	const [obj, { branding }] = await Promise.all([getObject(number, origin), getSettings('branding')]);
	if (!obj) return null;
	const record = dublinCoreRecord({
		number: obj.number,
		accessionNumber: obj.accessionNumber,
		title: obj.title,
		objectType: obj.objectType,
		maker: obj.maker,
		dateMade: obj.dateMade,
		description: obj.description,
		inscription: obj.inscription,
		materials: obj.materials,
		tags: obj.tags,
		dimensions: obj.dimensions.display,
		dimensionsNote: obj.dimensions.note,
		creditLine: obj.creditLine,
		textRights: obj.textRights,
		collection: obj.collection?.name ?? null,
		parentUrl: obj.parent?.link ?? null,
		partUrls: obj.parts.map((p) => p.link),
		iiifManifest: obj.links.iiifManifest,
		apiUrl: obj.links.self,
		websiteUrl: obj.links.website,
		publisher: branding.orgName
	});
	const vary = { Vary: 'Host, X-Forwarded-Host, Accept' };
	return format === 'xml' ? apiXml(dublinCoreXml(record)) : apiJson(dublinCoreJson(record, obj.links.self), 200, vary);
}

/**
 * A page of Public objects as Dublin Core, searched and paged exactly like /api/v1/objects.
 * Collections, wholes and parts for the whole page are read in three queries, not per object.
 */
export async function dublinCoreList(query: ObjectQuery, origin: string, format: DcFormat) {
	const [c, { branding }, found] = await Promise.all([context(origin), getSettings('branding'), findObjects(query)]);
	const { total, rows, page, pageSize, pages } = found;
	const ids = rows.map((r) => Number(r.id));
	const list = (v: number[]) => sql.join(v.map((i) => sql`${i}`), sql`, `);
	const groupIds = [...new Set(rows.map((r) => Number(r.collection_group_id)).filter((v) => v > 0))];
	const parentIds = [...new Set(rows.map((r) => Number(r.parent_id)).filter((v) => v > 0))];
	const [primaries, groups, parents, parts] = (await Promise.all([
		primaryImages(ids),
		groupIds.length ? db().execute(sql`SELECT id, name FROM public_collection_group WHERE id IN (${list(groupIds)})`) : Promise.resolve([]),
		parentIds.length ? db().execute(sql`SELECT id, object_number FROM public_object WHERE id IN (${list(parentIds)})`) : Promise.resolve([]),
		ids.length ? db().execute(sql`SELECT parent_id, object_number FROM public_object WHERE parent_id IN (${list(ids)}) ORDER BY accession_sort_key NULLS LAST, object_number`) : Promise.resolve([])
	])) as [Map<number, Row>, Row[], Row[], Row[]];
	const groupName = new Map(groups.map((g) => [Number(g.id), String(g.name)]));
	const parentNumber = new Map(parents.map((p) => [Number(p.id), String(p.object_number)]));
	const partsOf = new Map<number, string[]>();
	for (const p of parts) partsOf.set(Number(p.parent_id), [...(partsOf.get(Number(p.parent_id)) ?? []), objectApiUrl(origin, String(p.object_number))]);
	const items = rows.map((r) => {
		const id = Number(r.id);
		const sum = summary(r, primaries.get(id), c);
		const parent = parentNumber.get(Number(r.parent_id));
		const source: DcSource = {
			number: sum.number,
			accessionNumber: sum.accessionNumber,
			title: sum.title,
			objectType: sum.objectType,
			maker: sum.maker,
			dateMade: sum.dateMade,
			description: s(r.description),
			inscription: s(r.inscription),
			materials: (r.materials as string[]) ?? [],
			tags: (r.subject_tags as string[]) ?? [],
			dimensions: describeSize({ heightMm: n(r.height_mm), widthMm: n(r.width_mm), depthMm: n(r.depth_mm), weightG: n(r.weight_g) }, c.units) || null,
			dimensionsNote: s(r.dimensions_note),
			creditLine: s(r.credit_line),
			textRights: c.textRights,
			collection: groupName.get(Number(r.collection_group_id)) ?? null,
			parentUrl: parent ? objectApiUrl(origin, parent) : null,
			partUrls: partsOf.get(id) ?? [],
			iiifManifest: sum.links.iiifManifest,
			apiUrl: sum.links.self,
			websiteUrl: sum.links.website,
			publisher: branding.orgName
		};
		return { id: sum.links.self, record: dublinCoreRecord(source) };
	});
	const links = pageLinks(`${origin}/api/v1/dublin-core`, query, page, pages, format === 'xml' ? { format: 'xml' } : {});
	if (format === 'xml') return apiXml(dublinCoreListXml(items.map((i) => i.record), { total, page, pageSize, pages, next: links.next, prev: links.prev }));
	return apiJson({ total, page, pageSize, pages, links, items: items.map((i) => dublinCoreJson(i.record, i.id)) }, 200, { Vary: 'Host, X-Forwarded-Host, Accept' });
}
