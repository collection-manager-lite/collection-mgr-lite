/**
 * JSON export of objects: full records with their related data (location
 * path, collection, parts, media and attachment details, stories,
 * valuations, location history and Spectrum actions), in the format
 * described by src/lib/object-json.schema.json and docs/object-json.md.
 *
 * Unlike the CSV export it is a staff copy of the whole record, so staff
 * notes and valuations are included. Contact details of people are never
 * included: only their names. Files (images, documents) are listed but not
 * included; full backups are in Settings, Backups. User fields are keyed by
 * their code (UF-0001), with their names listed once at the top; restricted
 * ones are only in an Admin's export.
 *
 * Rows are read and written a chunk at a time so a very large collection is
 * streamed and never held in memory as one document.
 */
import { asc, inArray } from 'drizzle-orm';
import { db, schema } from './db';
import { orderedIds, type ObjectFilters } from './objects';
import { getSettings } from './settings';
import { userFieldsFor } from './user-fields';
import type { UserFieldDef } from '#lib/user-fields.ts';

export const JSON_FORMAT = 'collection-mgr-lite.objects';
export const JSON_VERSION = 1;
const CHUNK = 500;

const o = schema.object;
type ObjectRow = typeof o.$inferSelect;

const isoTime = (v: Date | string | null | undefined) => (v ? new Date(v).toISOString() : null);
const day = (v: string | Date | null | undefined) => (v ? String(v instanceof Date ? v.toISOString() : v).slice(0, 10) : null);

/** Names for ids, read once per export or import. */
export interface Lookups {
	label: Map<number, string>;
	location: Map<number, { code: string; name: string; path: string }>;
	group: Map<number, string>;
	party: Map<number, string>;
	user: Map<string, string>;
	rights: Map<number, { label: string; code: string | null; url: string | null; holder: string | null }>;
	/** Pick list of each value (filled by the JSON import, which needs it). */
	labelList?: Map<number, string>;
	/** User fields on objects that this person may see, retired ones included (restricted ones for Admins only). */
	userFields: UserFieldDef[];
	/** User fields on stories, on the same terms. Optional so callers that never touch stories can leave it out. */
	storyFields?: UserFieldDef[];
}

/**
 * Pick lists, locations, groups, contacts, users, rights and user fields, loaded once so an export or import does not query per object.
 * `role` decides whether restricted user fields are included (Admins only).
 */
export async function loadLookups(role: string | null | undefined): Promise<Lookups> {
	const [lookups, locations, groups, parties, users, rights, userFields, storyFields] = await Promise.all([
		db().select({ id: schema.lookup.id, label: schema.lookup.label }).from(schema.lookup),
		db().select({ id: schema.location.id, parentId: schema.location.parentId, code: schema.location.code, name: schema.location.name }).from(schema.location),
		db().select({ id: schema.collectionGroup.id, name: schema.collectionGroup.name }).from(schema.collectionGroup),
		db().select({ id: schema.party.id, name: schema.party.name }).from(schema.party),
		db().select({ id: schema.user.id, first: schema.user.firstName, last: schema.user.lastName }).from(schema.user),
		db().select().from(schema.rights),
		userFieldsFor('object', role, true),
		userFieldsFor('story', role, true)
	]);
	const byId = new Map(locations.map((l) => [l.id, l]));
	const pathOf = (id: number) => {
		const names: string[] = [];
		const seen = new Set<number>();
		for (let cur = byId.get(id); cur && !seen.has(cur.id); cur = cur.parentId ? byId.get(cur.parentId) : undefined) {
			seen.add(cur.id);
			names.unshift(cur.name);
		}
		return names.join(' > ');
	};
	return {
		label: new Map(lookups.map((x) => [x.id, x.label])),
		location: new Map(locations.map((l) => [l.id, { code: l.code, name: l.name, path: pathOf(l.id) }])),
		group: new Map(groups.map((x) => [x.id, x.name])),
		party: new Map(parties.map((x) => [x.id, x.name])),
		user: new Map(users.map((u) => [u.id, `${u.first} ${u.last}`.trim()])),
		rights: new Map(rights.map((r) => [r.id, { label: r.label, code: r.licenceCode, url: r.url, holder: r.holder }])),
		userFields,
		storyFields
	};
}

function group<T>(rows: T[], key: (r: T) => number | null): Map<number, T[]> {
	const m = new Map<number, T[]>();
	for (const r of rows) {
		const k = key(r);
		if (k === null) continue;
		const list = m.get(k) ?? [];
		list.push(r);
		m.set(k, list);
	}
	return m;
}

/** Full records for a set of objects, in the order of the ids given. */
export async function objectRecords(ids: number[], L: Lookups): Promise<Record<string, unknown>[]> {
	if (!ids.length) return [];
	const place = new Map(ids.map((id, n) => [id, n]));
	const [rows, parts, media, attachments, stories, valuations, movements, procedures] = await Promise.all([
		db().select().from(o).where(inArray(o.id, ids)),
		db().select({ parentId: o.parentId, number: o.objectNumber }).from(o).where(inArray(o.parentId, ids)).orderBy(asc(o.accessionSortKey), asc(o.objectNumber)),
		db()
			.select()
			.from(schema.media)
			.where(inArray(schema.media.objectId, ids))
			.orderBy(asc(schema.media.sortOrder), asc(schema.media.id)),
		db()
			.select()
			.from(schema.attachment)
			.where(inArray(schema.attachment.objectId, ids))
			.orderBy(asc(schema.attachment.sortOrder), asc(schema.attachment.id)),
		db()
			.select()
			.from(schema.story)
			.where(inArray(schema.story.objectId, ids))
			.orderBy(asc(schema.story.sortOrder), asc(schema.story.id)),
		db()
			.select()
			.from(schema.valuation)
			.where(inArray(schema.valuation.objectId, ids))
			.orderBy(asc(schema.valuation.valuedOn), asc(schema.valuation.id)),
		db()
			.select()
			.from(schema.movement)
			.where(inArray(schema.movement.objectId, ids))
			.orderBy(asc(schema.movement.movedAt), asc(schema.movement.id)),
		db()
			.select()
			.from(schema.procedureEvent)
			.where(inArray(schema.procedureEvent.objectId, ids))
			.orderBy(asc(schema.procedureEvent.at), asc(schema.procedureEvent.id))
	]);
	rows.sort((a, b) => place.get(a.id)! - place.get(b.id)!);
	const parentIds = [...new Set(rows.map((r) => r.parentId).filter((x): x is number => !!x))];
	const parents = parentIds.length ? await db().select({ id: o.id, number: o.objectNumber }).from(o).where(inArray(o.id, parentIds)) : [];
	const parentNumber = new Map(parents.map((p) => [p.id, p.number]));
	const P = group(parts, (r) => r.parentId);
	const M = group(
		media.filter((m) => m.active),
		(r) => r.objectId
	);
	const A = group(
		attachments.filter((a) => a.active),
		(r) => r.objectId
	);
	const S = group(
		stories.filter((s) => s.active),
		(r) => r.objectId
	);
	const V = group(
		valuations.filter((v) => v.active),
		(r) => r.objectId
	);
	const MV = group(movements, (r) => r.objectId);
	const PR = group(procedures, (r) => r.objectId);
	return rows.map((r) =>
		toRecord(r, L, {
			parent: r.parentId ? (parentNumber.get(r.parentId) ?? null) : null,
			parts: (P.get(r.id) ?? []).map((p) => p.number),
			media: M.get(r.id) ?? [],
			attachments: A.get(r.id) ?? [],
			stories: S.get(r.id) ?? [],
			valuations: V.get(r.id) ?? [],
			movements: MV.get(r.id) ?? [],
			procedures: PR.get(r.id) ?? []
		})
	);
}

interface Related {
	parent: string | null;
	parts: string[];
	media: (typeof schema.media.$inferSelect)[];
	attachments: (typeof schema.attachment.$inferSelect)[];
	stories: (typeof schema.story.$inferSelect)[];
	valuations: (typeof schema.valuation.$inferSelect)[];
	movements: (typeof schema.movement.$inferSelect)[];
	procedures: (typeof schema.procedureEvent.$inferSelect)[];
}

/** The catalogue part of a record (what an import can compare and change), plus read only details. */
export function catalogueRecord(r: ObjectRow, L: Lookups) {
	const label = (id: number | null) => (id ? (L.label.get(id) ?? null) : null);
	const party = (id: number | null) => (id ? (L.party.get(id) ?? null) : null);
	const loc = L.location.get(r.currentLocationId);
	return {
		number: r.objectNumber,
		accessionNumber: r.accessionNumber,
		status: r.status,
		missing: !!r.missingAt,
		title: r.title,
		description: r.description,
		objectType: label(r.objectTypeId),
		materials: r.materialIds.map((m) => L.label.get(m)).filter((x): x is string => !!x),
		tags: r.subjectTags,
		maker: r.maker,
		dateMade: r.dateMade,
		yearFrom: r.dateMadeFrom,
		yearTo: r.dateMadeTo,
		dimensions: { heightMm: r.heightMm, widthMm: r.widthMm, depthMm: r.depthMm, weightG: r.weightG, note: r.dimensionsNote },
		creditLine: r.creditLine,
		inscription: r.inscription,
		notes: r.notes,
		condition: { label: label(r.conditionId), note: r.conditionNote, date: day(r.conditionDate) },
		hazards: r.hazardIds.map((h) => L.label.get(h)).filter((x): x is string => !!x),
		hazardNote: r.hazardNote,
		location: { code: loc?.code ?? '', name: loc?.name ?? null, path: loc?.path ?? null },
		collection: r.collectionGroupId ? { id: r.collectionGroupId, name: L.group.get(r.collectionGroupId) ?? '' } : null,
		visibility: r.visibility,
		restrictedReason: label(r.restrictedReasonId),
		restrictedNote: r.restrictedNote,
		userFields: Object.fromEntries(L.userFields.filter((f) => r.userFields[f.code] !== undefined).map((f) => [f.code, r.userFields[f.code]])),
		entry: {
			receiptNumber: r.receiptNumber,
			date: day(r.entryDate),
			reason: label(r.entryReasonId),
			source: party(r.entryPartyId),
			note: r.entryNote,
			decision: r.decision,
			decisionNote: r.decisionNote
		},
		acquisition: {
			method: label(r.acquisitionMethodId),
			source: party(r.acquisitionPartyId),
			date: day(r.acquisitionDate),
			note: r.acquisitionNote,
			titleTransferred: r.titleTransferred,
			accessionedAt: isoTime(r.accessionedAt)
		}
	};
}

function toRecord(r: ObjectRow, L: Lookups, x: Related): Record<string, unknown> {
	const label = (id: number | null) => (id ? (L.label.get(id) ?? null) : null);
	const user = (id: string | null) => (id ? (L.user.get(id) ?? null) : null);
	const code = (id: number | null) => (id ? (L.location.get(id)?.code ?? null) : null);
	const cat = catalogueRecord(r, L);
	return {
		...cat,
		parent: x.parent,
		parts: x.parts,
		exit:
			r.exitStartedAt || r.exitedAt
				? {
						reason: label(r.exitReasonId),
						recipient: r.exitPartyId ? (L.party.get(r.exitPartyId) ?? null) : null,
						date: day(r.exitDate),
						authorisedBy: r.exitAuthorisedBy,
						note: r.exitNote,
						startedAt: isoTime(r.exitStartedAt),
						completedAt: isoTime(r.exitedAt)
					}
				: null,
		media: x.media.map((m) => ({
			id: m.id,
			kind: m.kind,
			filename: m.originalFilename,
			path: m.originalPath,
			mime: m.mime,
			size: m.size,
			checksum: m.checksum,
			width: m.width,
			height: m.height,
			primary: m.isPrimary,
			caption: m.caption,
			alt: m.altText,
			visibility: m.visibility,
			rights: m.rightsId ? (L.rights.get(m.rightsId) ?? null) : null
		})),
		attachments: x.attachments.map((a) => ({
			id: a.id,
			title: a.title,
			description: a.description,
			filename: a.originalFilename,
			path: a.path,
			mime: a.mime,
			size: a.size,
			checksum: a.checksum,
			pages: a.pageCount,
			visibility: a.visibility
		})),
		stories: x.stories.map((s) => ({
			id: s.id,
			title: s.title,
			storyteller: s.storyteller,
			sourceNote: s.sourceNote,
			markdown: s.body,
			visibility: s.visibility,
			restrictedReason: label(s.restrictedReasonId),
			featuredMediaId: s.featuredMediaId,
			sortOrder: s.sortOrder,
			userFields: Object.fromEntries((L.storyFields ?? []).filter((f) => s.userFields[f.code] !== undefined).map((f) => [f.code, s.userFields[f.code]])),
			createdAt: isoTime(s.createdAt),
			updatedAt: isoTime(s.updatedAt)
		})),
		valuations: x.valuations.map((v) => ({
			id: v.id,
			amount: v.amount,
			currency: v.currency,
			valuedOn: day(v.valuedOn)!,
			type: v.type,
			valuer: v.valuer,
			notes: v.notes
		})),
		movements: x.movements.map((m) => ({ at: isoTime(m.movedAt), from: code(m.fromLocationId), to: code(m.toLocationId) ?? '', by: user(m.movedBy), reason: m.reason })),
		procedures: x.procedures.map((p) => ({ type: p.type, at: isoTime(p.at), date: day(p.eventDate), by: user(p.userId), notes: p.notes })),
		createdAt: isoTime(r.createdAt),
		updatedAt: isoTime(r.updatedAt)
	};
}

/**
 * Every object matching the filters (the same filters and order as the CSV
 * export), as the opening of the document, then a chunk of records at a
 * time, then the closing. Joined together the pieces are one JSON document.
 */
export async function exportObjectsJson(filters: ObjectFilters, role: string | null | undefined): Promise<{ count: number; pieces: () => AsyncGenerator<string> }> {
	const ids = await orderedIds(filters);
	const { branding } = await getSettings('branding');
	async function* pieces(): AsyncGenerator<string> {
		const L = await loadLookups(role);
		const head = {
			format: JSON_FORMAT,
			version: JSON_VERSION,
			exportedAt: new Date().toISOString(),
			collection: branding.orgName || null,
			userFieldDefinitions: Object.fromEntries(
				[...L.userFields, ...(L.storyFields ?? [])].map((f) => [f.code, { record: f.recordType, name: f.name, type: f.dataType, section: f.section, ...(f.dataType === 'choice' ? { choices: f.choices } : {}), ...(f.restricted ? { restricted: true } : {}), ...(f.active ? {} : { retired: true }) }])
			),
			count: ids.length
		};
		// Open the document by hand so the objects array can be written as it is read.
		yield JSON.stringify(head, null, 2).replace(/\n}$/, ',\n  "objects": [');
		for (let i = 0; i < ids.length; i += CHUNK) {
			const records = await objectRecords(ids.slice(i, i + CHUNK), L);
			const text = records.map((rec) => '\n    ' + JSON.stringify(rec)).join(',');
			yield (i > 0 ? ',' : '') + text;
		}
		yield '\n  ]\n}\n';
	}
	return { count: ids.length, pieces };
}
