/**
 * Private calendar feed links. Each person may make one; only a SHA-256 hash of its token is
 * stored, so the link is shown once and can be reset (which stops the old link working).
 */
import { createHash, randomBytes } from 'node:crypto';
import { and, asc, eq, gte } from 'drizzle-orm';
import { audit } from './audit';
import { db, schema } from './db';
import type { FeedEvent } from './ical';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Make a new private calendar feed link for a person. Only its hash is stored, so old links stop working. */
export async function resetFeedToken(userId: string): Promise<string> {
	const token = randomBytes(24).toString('base64url');
	await db().update(schema.user).set({ calendarFeedHash: hash(token) }).where(eq(schema.user.id, userId));
	await audit({ userId, table: 'user', recordId: userId, action: 'calendar-feed', note: 'Made a new calendar feed link' });
	return token;
}

/** Turn off a person's calendar feed link. */
export async function stopFeed(userId: string) {
	await db().update(schema.user).set({ calendarFeedHash: null }).where(eq(schema.user.id, userId));
	await audit({ userId, table: 'user', recordId: userId, action: 'calendar-feed', note: 'Turned off the calendar feed link' });
}

/**
 * The person a calendar feed link belongs to, or null when the link is unknown, malformed or the person is inactive.
 */
export async function userForFeed(token: string) {
	if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
	const [u] = await db()
		.select({ id: schema.user.id, firstName: schema.user.firstName, active: schema.user.active })
		.from(schema.user)
		.where(eq(schema.user.calendarFeedHash, hash(token)));
	return u?.active ? u : null;
}

/** The person's entries from 60 days ago onwards, cancelled ones included so calendars drop them. */
export async function feedEvents(userId: string): Promise<FeedEvent[]> {
	const e = schema.rosterEntry;
	const rows = await db()
		.select({ id: e.id, startsAt: e.startsAt, endsAt: e.endsAt, note: e.note, status: e.status, updatedAt: e.updatedAt, duty: schema.rosterDuty.name })
		.from(e)
		.innerJoin(schema.rosterDuty, eq(schema.rosterDuty.id, e.dutyId))
		.where(and(eq(e.userId, userId), gte(e.startsAt, new Date(Date.now() - 60 * 86_400_000))))
		.orderBy(asc(e.startsAt))
		.limit(2000);
	return rows.map((r) => ({ id: r.id, summary: r.duty, description: r.note, start: r.startsAt, end: r.endsAt, updated: r.updatedAt, cancelled: r.status === 'cancelled' }));
}
