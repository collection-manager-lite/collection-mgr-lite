/**
 * Stories about an object: memories, oral history notes or research. The
 * body is Markdown written in the rich text editor. Stories are Private by
 * default and reach the website only when the story and its object are both
 * Public (see the public_story view). Nothing is ever deleted: a story is
 * retired and can be restored.
 */
import { and, asc, desc, eq, max } from 'drizzle-orm';
import { audit, diff } from './audit';
import { db, schema } from './db';

const s = schema.story;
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
}

/** 200 000 characters is a long book chapter; more is almost certainly a mistake. */
const MAX_BODY = 200_000;

async function writable(objectId: number) {
	const [obj] = await db().select({ status: schema.object.status }).from(schema.object).where(eq(schema.object.id, objectId));
	if (!obj) throw new StoryRuleError('Object not found.');
	if (obj.status === 'deleted' || obj.status === 'exited') throw new StoryRuleError('This record is read only.');
}

async function clean(objectId: number, input: StoryInput): Promise<StoryInput> {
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

export async function addStory(objectId: number, input: StoryInput, userId: string) {
	await writable(objectId);
	const v = await clean(objectId, input);
	const [{ top }] = await db().select({ top: max(s.sortOrder) }).from(s).where(eq(s.objectId, objectId));
	const [row] = await db()
		.insert(s)
		.values({ objectId, ...v, sortOrder: (top ?? 0) + 10, createdBy: userId, updatedBy: userId })
		.returning({ id: s.id });
	await audit({ userId, table: 'story', recordId: row.id, action: 'create', changes: diff(null, { objectId, title: v.title, visibility: v.visibility }) });
	return row.id;
}

async function getStory(id: number) {
	const [row] = await db().select().from(s).where(eq(s.id, id));
	if (!row) throw new StoryRuleError('Story not found.');
	return row;
}

export async function updateStory(id: number, input: StoryInput, userId: string) {
	const row = await getStory(id);
	await writable(row.objectId);
	const v = await clean(row.objectId, input);
	const before = Object.fromEntries(Object.keys(v).map((k) => [k, (row as Record<string, unknown>)[k]]));
	const changes = diff(before, v as unknown as Record<string, unknown>);
	if (!Object.keys(changes).length) return;
	await db().update(s).set({ ...v, updatedBy: userId, updatedAt: new Date() }).where(eq(s.id, id));
	// The body can be long: record that it changed, not the whole text twice.
	if (changes.body) changes.body = { before: '(earlier text)', after: '(new text)' };
	await audit({ userId, table: 'story', recordId: id, action: 'update', changes });
}

export async function setStoryActive(id: number, active: boolean, userId: string) {
	const row = await getStory(id);
	await writable(row.objectId);
	await db().update(s).set({ active, updatedBy: userId, updatedAt: new Date() }).where(eq(s.id, id));
	await audit({ userId, table: 'story', recordId: id, action: active ? 'restore' : 'retire', changes: { active: { before: !active, after: active } } });
}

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
			updatedAt: s.updatedAt,
			updatedByFirst: schema.user.firstName,
			updatedByLast: schema.user.lastName
		})
		.from(s)
		.leftJoin(schema.user, eq(schema.user.id, s.updatedBy))
		.where(includeRetired ? eq(s.objectId, objectId) : and(eq(s.objectId, objectId), eq(s.active, true)))
		.orderBy(desc(s.active), asc(s.sortOrder), asc(s.id));
}
