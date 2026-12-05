/**
 * Roster messages. Everyone writes only to the roster managers' inbox: each new message starts a
 * thread between that person and the roster managers, and managers reply in it. Roster managers
 * see every thread; anyone else sees only their own. No person to person messages and no
 * attachments. Messages are withdrawn by their sender, never deleted.
 */
import { and, asc, desc, eq, gt, isNull, ne, sql } from 'drizzle-orm';
import { canManageRoster } from '#lib/roster.ts';
import { audit } from './audit';
import { db, schema } from './db';
import { queueNotice, rosterManagers, RosterError, type Viewer } from './roster';

const m = schema.message;
const u = schema.user;

const MAX_BODY = 4000;

function cleanBody(body: string) {
	const b = body.trim().slice(0, MAX_BODY);
	if (!b) throw new RosterError('Write a message first.');
	return b;
}

/** Start a message thread to the roster managers' inbox. */
export async function startThread(viewer: Viewer, subject: string, body: string) {
	const s = subject.trim().slice(0, 150);
	if (!s) throw new RosterError('Enter a subject.');
	const text = cleanBody(body);
	const [row] = await db().insert(m).values({ threadOwnerId: viewer.id, senderId: viewer.id, subject: s, body: text }).returning({ id: m.id });
	await markRead(row.id, viewer.id, row.id);
	await audit({ userId: viewer.id, table: 'message', recordId: row.id, action: 'create', note: 'New thread' });
	await notifyManagers(viewer.id, row.id, `New roster message: ${s}`);
	return row.id;
}

async function getThread(threadId: number) {
	const [root] = await db().select().from(m).where(and(eq(m.id, threadId), isNull(m.parentId)));
	if (!root) throw new RosterError('That conversation was not found.');
	return root;
}

function assertCanSee(root: { threadOwnerId: string }, viewer: Viewer) {
	if (root.threadOwnerId !== viewer.id && !canManageRoster(viewer)) throw new RosterError('That conversation was not found.');
}

/** Reply in a thread the viewer can see. */
export async function reply(viewer: Viewer, threadId: number, body: string) {
	const root = await getThread(threadId);
	assertCanSee(root, viewer);
	const text = cleanBody(body);
	const [row] = await db().insert(m).values({ threadOwnerId: root.threadOwnerId, senderId: viewer.id, parentId: root.id, body: text }).returning({ id: m.id });
	await markRead(root.id, viewer.id, row.id);
	await audit({ userId: viewer.id, table: 'message', recordId: row.id, action: 'create', note: `Reply in thread ${root.id}` });
	const link = `/admin/messages/${root.id}`;
	if (viewer.id !== root.threadOwnerId) await queueNotice(root.threadOwnerId, 'message', `A roster manager replied: ${root.subject}`, link);
	await notifyManagers(viewer.id, root.id, `New reply: ${root.subject}`);
	return row.id;
}

/** Tell every roster manager except the sender. */
async function notifyManagers(senderId: string, threadId: number, text: string) {
	for (const mgr of await rosterManagers()) {
		if (mgr.id !== senderId) await queueNotice(mgr.id, 'message', text, `/admin/messages/${threadId}`);
	}
}

/** Withdraw one of your own messages (logical delete). Returns the thread id. */
export async function withdraw(viewer: Viewer, messageId: number) {
	const [row] = await db().select().from(m).where(eq(m.id, messageId));
	if (!row || !row.active) throw new RosterError('That message was not found.');
	if (row.senderId !== viewer.id) throw new RosterError('You can withdraw only your own messages.');
	await db().update(m).set({ active: false }).where(eq(m.id, messageId));
	await audit({ userId: viewer.id, table: 'message', recordId: messageId, action: 'withdraw' });
	return row.parentId ?? row.id;
}

/** Remember the last message a person has read in a thread, for unread counts. */
export async function markRead(threadId: number, userId: string, lastId: number) {
	await db()
		.insert(schema.messageRead)
		.values({ threadId, userId, lastReadId: lastId })
		.onConflictDoUpdate({ target: [schema.messageRead.threadId, schema.messageRead.userId], set: { lastReadId: sql`greatest(${schema.messageRead.lastReadId}, ${lastId})` } });
}

/** Threads the viewer can see, newest activity first, with unread counts. */
export async function listThreads(viewer: Viewer) {
	const manager = canManageRoster(viewer);
	const roots = await db()
		.select({ id: m.id, subject: m.subject, ownerId: m.threadOwnerId, createdAt: m.createdAt, firstName: u.firstName, lastName: u.lastName, image: u.image })
		.from(m)
		.innerJoin(u, eq(u.id, m.threadOwnerId))
		.where(and(isNull(m.parentId), manager ? undefined : eq(m.threadOwnerId, viewer.id)))
		.orderBy(desc(m.id))
		.limit(500);
	if (!roots.length) return [];
	const ids = roots.map((r) => r.id);
	const stats = await db()
		.select({
			thread: sql<number>`coalesce(${m.parentId}, ${m.id})`.as('thread'),
			last: sql<number>`max(${m.id})`,
			lastAt: sql<string>`max(${m.createdAt})`,
			count: sql<number>`count(*)`
		})
		.from(m)
		.where(sql`coalesce(${m.parentId}, ${m.id}) in ${ids}`)
		.groupBy(sql`coalesce(${m.parentId}, ${m.id})`);
	const unread = await db()
		.select({ thread: sql<number>`coalesce(${m.parentId}, ${m.id})`, n: sql<number>`count(*)` })
		.from(m)
		.leftJoin(schema.messageRead, and(eq(schema.messageRead.userId, viewer.id), eq(schema.messageRead.threadId, sql`coalesce(${m.parentId}, ${m.id})`)))
		.where(and(sql`coalesce(${m.parentId}, ${m.id}) in ${ids}`, ne(m.senderId, viewer.id), eq(m.active, true), sql`${m.id} > coalesce(${schema.messageRead.lastReadId}, 0)`))
		.groupBy(sql`coalesce(${m.parentId}, ${m.id})`);
	const byId = new Map(stats.map((s) => [Number(s.thread), s]));
	const unreadBy = new Map(unread.map((x) => [Number(x.thread), Number(x.n)]));
	return roots
		.map((r) => {
			const s = byId.get(r.id);
			return {
				id: r.id,
				subject: r.subject ?? '(no subject)',
				ownerId: r.ownerId,
				personName: `${r.firstName} ${r.lastName}`,
				image: r.image,
				count: Number(s?.count ?? 1),
				lastAt: s?.lastAt ? new Date(s.lastAt).toISOString() : r.createdAt.toISOString(),
				lastId: Number(s?.last ?? r.id),
				unread: unreadBy.get(r.id) ?? 0
			};
		})
		.sort((a, b) => b.lastId - a.lastId);
}

/** One thread with its messages; marks it read for the viewer. */
export async function getThreadWithMessages(viewer: Viewer, threadId: number) {
	const root = await getThread(threadId);
	assertCanSee(root, viewer);
	const rows = await db()
		.select({ id: m.id, senderId: m.senderId, body: m.body, active: m.active, createdAt: m.createdAt, firstName: u.firstName, lastName: u.lastName, image: u.image, role: u.role, canManageRoster: u.canManageRoster })
		.from(m)
		.innerJoin(u, eq(u.id, m.senderId))
		.where(sql`coalesce(${m.parentId}, ${m.id}) = ${root.id}`)
		.orderBy(asc(m.id));
	const [owner] = await db().select({ firstName: u.firstName, lastName: u.lastName, image: u.image }).from(u).where(eq(u.id, root.threadOwnerId));
	const last = rows[rows.length - 1]?.id ?? root.id;
	await markRead(root.id, viewer.id, last);
	return {
		id: root.id,
		subject: root.subject ?? '(no subject)',
		ownerId: root.threadOwnerId,
		ownerName: owner ? `${owner.firstName} ${owner.lastName}` : '',
		messages: rows.map((r) => ({
			id: r.id,
			senderId: r.senderId,
			senderName: `${r.firstName} ${r.lastName}`,
			image: r.image,
			fromManager: r.senderId !== root.threadOwnerId,
			mine: r.senderId === viewer.id,
			body: r.active ? r.body : null,
			createdAt: r.createdAt.toISOString()
		}))
	};
}

/** Unread messages for the side menu badge. */
export async function unreadCount(viewer: Viewer): Promise<number> {
	const manager = canManageRoster(viewer);
	const [row] = await db()
		.select({ n: sql<number>`count(*)` })
		.from(m)
		.leftJoin(schema.messageRead, and(eq(schema.messageRead.userId, viewer.id), eq(schema.messageRead.threadId, sql`coalesce(${m.parentId}, ${m.id})`)))
		.where(
			and(
				ne(m.senderId, viewer.id),
				eq(m.active, true),
				manager ? undefined : eq(m.threadOwnerId, viewer.id),
				gt(m.id, sql`coalesce(${schema.messageRead.lastReadId}, 0)`)
			)
		);
	return Number(row?.n ?? 0);
}
