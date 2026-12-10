/**
 * Stories about an object: memories, oral history notes or research. The
 * body is Markdown written in the rich text editor. Stories are Private by
 * default and reach the website only when the story and its object are both
 * Public (see the public_story view). Nothing is ever deleted: a story is
 * retired and can be restored.
 */
import { and, asc, count, desc, eq, ilike, inArray, max, ne, or, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { likePattern, type DateRange, type SortDir } from '../table';
import { audit, diff } from './audit';
import { db, schema } from './db';
import { dateRangeSql } from './objects';
import { mergeUserFieldValues, userFieldChanges, userFieldsFromForm, type UserFieldValue } from '../user-fields';
import { userFieldsFor } from './user-fields';

const s = schema.story;
/** Thrown when a story change breaks a rule; routes show its message to the person. */
export class StoryRuleError extends Error {}

export type Visibility = 'public' | 'private' | 'restricted';

export interface StoryInput {
	title: string;
	body: string;
	storyteller: string | null;
	sourceNote: string | null;
	featuredMediaId: number | null;
	visibility: Visibility;
	restrictedReasonId: number | null;
	/**
	 * User field values from the form, keyed by code; null clears a value.
	 * Fields left out are kept, so a person who cannot see a restricted field
	 * never clears it by saving.
	 */
	userFields?: Record<string, UserFieldValue | null>;
}

/**
 * Read the story user fields a person may edit from a story form. Only
 * active fields their role can see are read, so saving never clears a field
 * they were not shown.
 * @throws StoryRuleError when a value is not valid or a required field is empty.
 */
export async function storyUserFieldsFromForm(form: FormData, role: string | null | undefined): Promise<Record<string, UserFieldValue | null>> {
	const r = userFieldsFromForm(form, await userFieldsFor('story', role));
	if (r.errors.length) throw new StoryRuleError(r.errors.join(' '));
	return r.values;
}

/** 200 000 characters is a long book chapter; more is almost certainly a mistake. */
const MAX_BODY = 200_000;

async function writable(objectId: number) {
	const [obj] = await db().select({ status: schema.object.status }).from(schema.object).where(eq(schema.object.id, objectId));
	if (!obj) throw new StoryRuleError('Object not found.');
	if (obj.status === 'deleted' || obj.status === 'exited') throw new StoryRuleError('This record is read only.');
}

async function clean(objectId: number, input: StoryInput): Promise<Omit<StoryInput, 'userFields'>> {
	const title = input.title.trim();
	if (!title) throw new StoryRuleError('Give the story a title.');
	if (title.length > 200) throw new StoryRuleError('The title is too long (200 characters at most).');
	const body = input.body.replace(/\r\n/g, '\n').trim();
	if (body.length > MAX_BODY) throw new StoryRuleError('The story is too long to save.');
	if (input.visibility === 'restricted' && !input.restrictedReasonId) throw new StoryRuleError('Choose a reason for Restricted.');
	let featuredMediaId = input.featuredMediaId;
	if (featuredMediaId) {
		const [m] = await db()
			.select({ objectId: schema.media.objectId, kind: schema.media.kind, active: schema.media.active })
			.from(schema.media)
			.where(eq(schema.media.id, featuredMediaId));
		if (!m || m.objectId !== objectId || m.kind !== 'image' || !m.active) featuredMediaId = null;
	}
	return {
		title,
		body,
		storyteller: input.storyteller?.trim().slice(0, 300) || null,
		sourceNote: input.sourceNote?.trim().slice(0, 2000) || null,
		featuredMediaId,
		visibility: input.visibility,
		restrictedReasonId: input.visibility === 'restricted' ? input.restrictedReasonId : null
	};
}

/** Add a story to an object, at the end of its list. */
export async function addStory(objectId: number, input: StoryInput, userId: string) {
	await writable(objectId);
	const v = await clean(objectId, input);
	const [{ top }] = await db().select({ top: max(s.sortOrder) }).from(s).where(eq(s.objectId, objectId));
	const userFields = mergeUserFieldValues({}, input.userFields ?? {});
	const [row] = await db()
		.insert(s)
		.values({ objectId, ...v, userFields, sortOrder: (top ?? 0) + 10, createdBy: userId, updatedBy: userId })
		.returning({ id: s.id });
	await audit({
		userId,
		table: 'story',
		recordId: row.id,
		action: 'create',
		changes: { ...diff(null, { objectId, title: v.title, visibility: v.visibility }), ...userFieldChanges({}, userFields) }
	});
	return row.id;
}

async function getStory(id: number) {
	const [row] = await db().select().from(s).where(eq(s.id, id));
	if (!row) throw new StoryRuleError('Story not found.');
	return row;
}

/** Change a story and record the change history. */
export async function updateStory(id: number, input: StoryInput, userId: string) {
	const row = await getStory(id);
	await writable(row.objectId);
	const v = await clean(row.objectId, input);
	const before = Object.fromEntries(Object.keys(v).map((k) => [k, (row as Record<string, unknown>)[k]]));
	const changes = diff(before, v as unknown as Record<string, unknown>);
	const userFields = input.userFields ? mergeUserFieldValues(row.userFields, input.userFields) : row.userFields;
	Object.assign(changes, userFieldChanges(row.userFields, userFields));
	if (!Object.keys(changes).length) return;
	await db().update(s).set({ ...v, userFields, updatedBy: userId, updatedAt: new Date() }).where(eq(s.id, id));
	// The body can be long: record that it changed, not the whole text twice.
	if (changes.body) changes.body = { before: '(earlier text)', after: '(new text)' };
	await audit({ userId, table: 'story', recordId: id, action: 'update', changes });
}

/** Retire or restore a story (logical delete). */
export async function setStoryActive(id: number, active: boolean, userId: string) {
	const row = await getStory(id);
	await writable(row.objectId);
	await db().update(s).set({ active, updatedBy: userId, updatedAt: new Date() }).where(eq(s.id, id));
	await audit({ userId, table: 'story', recordId: id, action: active ? 'restore' : 'retire', changes: { active: { before: !active, after: active } } });
}

/** The most stories one bulk action changes, so a request stays quick. */
export const BULK_MAX = 1000;

function bulkIds(ids: number[]) {
	const list = [...new Set(ids)].filter((id) => Number.isInteger(id) && id > 0);
	if (!list.length) throw new StoryRuleError('Select one or more stories first.');
	if (list.length > BULK_MAX) throw new StoryRuleError(`Select ${BULK_MAX} stories or fewer at a time.`);
	return list;
}

/**
 * Retire or restore many stories. Stories already in that state, and stories
 * on Deleted or Exited objects (read only), are skipped. Returns how many changed.
 */
export async function setStoriesActive(ids: number[], active: boolean, userId: string) {
	let n = 0;
	for (const id of bulkIds(ids)) {
		try {
			const row = await getStory(id);
			if (row.active === active) continue;
			await setStoryActive(id, active, userId);
			n++;
		} catch (e) {
			if (!(e instanceof StoryRuleError)) throw e;
		}
	}
	return n;
}

/**
 * Change the visibility of many stories. Stories that already have it, and
 * stories on Deleted or Exited objects, are skipped. Returns how many changed.
 */
export async function setStoriesVisibility(ids: number[], visibility: Visibility, restrictedReasonId: number | null, userId: string) {
	if (visibility === 'restricted' && !restrictedReasonId) throw new StoryRuleError('Choose a reason for Restricted.');
	const reason = visibility === 'restricted' ? restrictedReasonId : null;
	let n = 0;
	for (const id of bulkIds(ids)) {
		try {
			const row = await getStory(id);
			if (row.visibility === visibility && row.restrictedReasonId === reason) continue;
			await writable(row.objectId);
			await db().update(s).set({ visibility, restrictedReasonId: reason, updatedBy: userId, updatedAt: new Date() }).where(eq(s.id, id));
			const changes = diff({ visibility: row.visibility, restrictedReasonId: row.restrictedReasonId }, { visibility, restrictedReasonId: reason });
			await audit({ userId, table: 'story', recordId: id, action: 'update', changes });
			n++;
		} catch (e) {
			if (!(e instanceof StoryRuleError)) throw e;
		}
	}
	return n;
}

/** Move a story up or down one place. */
export async function moveStory(id: number, direction: 'up' | 'down', userId: string) {
	const row = await getStory(id);
	const list = await db()
		.select({ id: s.id })
		.from(s)
		.where(and(eq(s.objectId, row.objectId), eq(s.active, true)))
		.orderBy(asc(s.sortOrder), asc(s.id));
	const i = list.findIndex((x) => x.id === id);
	const j = direction === 'up' ? i - 1 : i + 1;
	if (i < 0 || j < 0 || j >= list.length) return;
	[list[i], list[j]] = [list[j], list[i]];
	await db().transaction(async (tx) => {
		for (const [n, x] of list.entries()) await tx.update(s).set({ sortOrder: (n + 1) * 10 }).where(eq(s.id, x.id));
	});
	await audit({ userId, table: 'story', recordId: id, action: 'reorder', note: direction });
}

/** Stories of one object in order; retired ones only when asked. */
export async function storiesForObject(objectId: number, includeRetired = false) {
	return db()
		.select({
			id: s.id,
			title: s.title,
			body: s.body,
			storyteller: s.storyteller,
			sourceNote: s.sourceNote,
			featuredMediaId: s.featuredMediaId,
			visibility: s.visibility,
			restrictedReasonId: s.restrictedReasonId,
			active: s.active,
			userFields: s.userFields,
			updatedAt: s.updatedAt,
			updatedByFirst: schema.user.firstName,
			updatedByLast: schema.user.lastName
		})
		.from(s)
		.leftJoin(schema.user, eq(schema.user.id, s.updatedBy))
		.where(includeRetired ? eq(s.objectId, objectId) : and(eq(s.objectId, objectId), eq(s.active, true)))
		.orderBy(desc(s.active), asc(s.sortOrder), asc(s.id));
}

// ---------------------------------------------------------------------------
// The Stories page: every story in one list, without opening each object
// ---------------------------------------------------------------------------

const o = schema.object;
export const STORY_SORTS = ['object', 'objectTitle', 'title', 'storyteller', 'visibility', 'updated'] as const;
export type StorySortKey = (typeof STORY_SORTS)[number];

export interface StoryListOptions {
	retired?: boolean;
	objectLike?: string;
	objectTitleLike?: string;
	titleLike?: string;
	tellerLike?: string;
	visibility?: Visibility | null;
	updatedRange?: DateRange | null;
	timeZone?: string;
	orderBy?: { key: StorySortKey; dir: SortDir } | null;
}

/** One page of stories across all objects for the Stories page, with filters. */
export async function listStories(page = 1, pageSize = 25, opts: StoryListOptions = {}) {
	const conds: (SQL | undefined)[] = [eq(s.active, !opts.retired), ne(o.status, 'deleted')];
	if (opts.objectLike?.trim()) conds.push(or(ilike(o.objectNumber, likePattern(opts.objectLike)), ilike(o.accessionNumber, likePattern(opts.objectLike))));
	if (opts.objectTitleLike?.trim()) conds.push(ilike(o.title, likePattern(opts.objectTitleLike)));
	if (opts.titleLike?.trim()) conds.push(or(ilike(s.title, likePattern(opts.titleLike)), ilike(s.body, likePattern(opts.titleLike))));
	if (opts.tellerLike?.trim()) conds.push(ilike(s.storyteller, likePattern(opts.tellerLike)));
	if (opts.visibility) conds.push(eq(s.visibility, opts.visibility));
	conds.push(dateRangeSql(s.updatedAt, opts.updatedRange, opts.timeZone ?? 'UTC'));
	const where = and(...conds);
	const sortExpr: Record<StorySortKey, SQL | AnyColumn> = {
		object: sql`coalesce(${o.accessionSortKey}, ${o.objectNumber})`,
		objectTitle: sql`lower(${o.title})`,
		title: sql`lower(${s.title})`,
		storyteller: sql`lower(${s.storyteller})`,
		visibility: s.visibility,
		updated: s.updatedAt
	};
	const by = opts.orderBy;
	const order = by ? [by.dir === 'desc' ? sql`${sortExpr[by.key]} DESC NULLS LAST` : sql`${sortExpr[by.key]} ASC NULLS LAST`, desc(s.id)] : [desc(s.updatedAt), desc(s.id)];
	const [rows, [{ total }]] = await Promise.all([
		db()
			.select({
				id: s.id,
				title: s.title,
				body: s.body,
				storyteller: s.storyteller,
				sourceNote: s.sourceNote,
				featuredMediaId: s.featuredMediaId,
				visibility: s.visibility,
				restrictedReasonId: s.restrictedReasonId,
				active: s.active,
				userFields: s.userFields,
				updatedAt: s.updatedAt,
				objectId: o.id,
				objectNumber: o.objectNumber,
				accessionNumber: o.accessionNumber,
				objectTitle: o.title,
				objectVisibility: o.visibility,
				objectStatus: o.status
			})
			.from(s)
			.innerJoin(o, eq(o.id, s.objectId))
			.where(where)
			.orderBy(...order)
			.limit(pageSize)
			.offset((page - 1) * pageSize),
		db().select({ total: count() }).from(s).innerJoin(o, eq(o.id, s.objectId)).where(where)
	]);
	return { rows, page, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

/** Numbers for the dashboard Stories card. */
export async function storyCounts() {
	const [row] = await db()
		.select({
			total: count(),
			objects: sql<number>`count(DISTINCT ${s.objectId})::int`,
			public: sql<number>`count(*) FILTER (WHERE ${s.visibility} = 'public')::int`,
			// Published means on the website: the object must be in the public view too.
			published: sql<number>`count(*) FILTER (WHERE ${s.visibility} = 'public' AND EXISTS (SELECT 1 FROM public_object po WHERE po.id = ${s.objectId}))::int`
		})
		.from(s)
		.innerJoin(o, eq(o.id, s.objectId))
		.where(and(eq(s.active, true), ne(o.status, 'deleted')));
	return { total: Number(row?.total ?? 0), objects: row?.objects ?? 0, public: row?.public ?? 0, published: row?.published ?? 0, hidden: (row?.public ?? 0) - (row?.published ?? 0) };
}

/** Objects a new story can be written about (not Deleted or Exited), for the object picker. */
export async function storyObjectSearch(q: string, limit = 20) {
	const term = q.trim();
	const rows = await db()
		.select({
			id: o.id,
			objectNumber: o.objectNumber,
			accessionNumber: o.accessionNumber,
			title: o.title,
			visibility: o.visibility,
			primaryMediaId: sql<number | null>`(SELECT m.id FROM ${schema.media} m WHERE m.object_id = ${o.id} AND m.is_primary AND m.active LIMIT 1)`,
			stories: sql<number>`(SELECT count(*)::int FROM ${s} x WHERE x.object_id = ${o.id} AND x.active)`
		})
		.from(o)
		.where(
			and(
				inArray(o.status, ['received', 'under_review', 'accessioned']),
				term ? or(ilike(o.objectNumber, likePattern(term)), ilike(o.accessionNumber, likePattern(term)), ilike(o.title, likePattern(term))) : undefined
			)
		)
		.orderBy(desc(o.updatedAt))
		.limit(limit + 1);
	return { rows: rows.slice(0, limit), more: rows.length > limit };
}

/** Active images of an object, to choose a story's featured image. */
export async function storyImages(objectId: number) {
	return db()
		.select({ id: schema.media.id, caption: schema.media.caption, originalFilename: schema.media.originalFilename, isPrimary: schema.media.isPrimary })
		.from(schema.media)
		.where(and(eq(schema.media.objectId, objectId), eq(schema.media.kind, 'image'), eq(schema.media.active, true)))
		.orderBy(desc(schema.media.isPrimary), asc(schema.media.sortOrder), asc(schema.media.id));
}

/** The object a story belongs to. */
export async function storyObjectId(id: number) {
	return (await getStory(id)).objectId;
}
