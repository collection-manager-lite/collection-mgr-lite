/**
 * Sign in limits (security review M1, the Team, 5 December 2026).
 *
 * The sign in form calls Better Auth on the server, which skips Better Auth's own rate limits,
 * so the form keeps its own counters in PostgreSQL (table sign_in_limit), which survive restarts:
 *
 *  - codes asked for, per email address and per device address, in a window (Settings, Sign in security);
 *  - wrong codes in a row per email address; after too many the address is locked for a while.
 *
 * Limits apply to any email typed, known or not, so they never reveal who has an account.
 */
import type { SecuritySettings } from '@cml/db';
import { eq, like, lt, sql } from 'drizzle-orm';
import { audit } from './audit';
import { db, schema } from './db';
import { getSetting } from './settings';

const t = schema.signInLimit;

export type LimitResult = { ok: true } | { ok: false; reason: 'locked' | 'too-many'; minutes: number };

const emailKey = (email: string) => `email:${email.trim().toLowerCase()}`;
const addressKey = (address: string) => `ip:${address || 'unknown'}`;

/** Pure decision used by the database code (unit tested). */
export function decide(
	row: { windowStart: Date; codes: number; lockedUntil: Date | null } | undefined,
	limit: number,
	windowMinutes: number,
	now: Date
): { windowStart: Date; codes: number; result: LimitResult } {
	if (row?.lockedUntil && row.lockedUntil > now) {
		return { windowStart: row.windowStart, codes: row.codes, result: { ok: false, reason: 'locked', minutes: Math.ceil((row.lockedUntil.getTime() - now.getTime()) / 60_000) } };
	}
	const fresh = !row || now.getTime() - row.windowStart.getTime() >= windowMinutes * 60_000;
	const windowStart = fresh ? now : row!.windowStart;
	const codes = (fresh ? 0 : row!.codes) + 1;
	if (codes > limit) {
		const minutes = Math.max(1, Math.ceil((windowStart.getTime() + windowMinutes * 60_000 - now.getTime()) / 60_000));
		return { windowStart, codes, result: { ok: false, reason: 'too-many', minutes } };
	}
	return { windowStart, codes, result: { ok: true } };
}

async function bumpCodes(key: string, limit: number, s: SecuritySettings, now: Date): Promise<LimitResult> {
	return db().transaction(async (tx) => {
		await tx.insert(t).values({ key, windowStart: now, codes: 0 }).onConflictDoNothing();
		const [row] = await tx.select().from(t).where(eq(t.key, key)).for('update');
		const d = decide(row, limit, s.windowMinutes, now);
		await tx.update(t).set({ windowStart: d.windowStart, codes: d.codes, updatedAt: now }).where(eq(t.key, key));
		return d.result;
	});
}

let lastTidy = 0;
/** Remove counters nobody has touched for a day (they are expiring auth data, not records). */
async function tidy(now: Date) {
	if (now.getTime() - lastTidy < 60 * 60_000) return;
	lastTidy = now.getTime();
	await db()
		.delete(t)
		.where(lt(t.updatedAt, new Date(now.getTime() - 24 * 60 * 60_000)))
		.catch(() => {});
}

/** Count a request for a code. Call before looking the person up. */
export async function allowCodeRequest(email: string, address: string, now = new Date()): Promise<LimitResult> {
	const s = await getSetting('security');
	void tidy(now);
	const byEmail = await bumpCodes(emailKey(email), s.codesPerEmail, s, now);
	if (!byEmail.ok) return byEmail;
	return bumpCodes(addressKey(address), s.codesPerAddress, s, now);
}

/** Is this email address locked after too many wrong codes? */
export async function lockedFor(email: string, now = new Date()): Promise<number> {
	const [row] = await db().select({ lockedUntil: t.lockedUntil }).from(t).where(eq(t.key, emailKey(email)));
	return row?.lockedUntil && row.lockedUntil > now ? Math.ceil((row.lockedUntil.getTime() - now.getTime()) / 60_000) : 0;
}

/** Count a wrong code; locks the address once the limit is reached. Returns minutes locked (0 if not). */
export async function recordWrongCode(email: string, now = new Date()): Promise<number> {
	const s = await getSetting('security');
	const key = emailKey(email);
	await db().insert(t).values({ key, windowStart: now }).onConflictDoNothing();
	const [row] = await db()
		.update(t)
		.set({ wrongGuesses: sql`${t.wrongGuesses} + 1`, updatedAt: now })
		.where(eq(t.key, key))
		.returning({ wrong: t.wrongGuesses });
	if (row && row.wrong >= s.wrongCodesBeforeLock) {
		await db()
			.update(t)
			.set({ lockedUntil: new Date(now.getTime() + s.lockMinutes * 60_000), wrongGuesses: 0 })
			.where(eq(t.key, key));
		await audit({ userId: null, table: 'sign_in_limit', recordId: key.slice(6), action: 'lock', note: `Locked for ${s.lockMinutes} minutes after ${row.wrong} wrong codes` });
		return s.lockMinutes;
	}
	return 0;
}

/** A right code clears the wrong code count. */
export async function recordSignIn(email: string) {
	await db().update(t).set({ wrongGuesses: 0, updatedAt: new Date() }).where(eq(t.key, emailKey(email)));
}

/** Email addresses locked right now, for Settings, Sign in security. */
export async function lockedEmails(now = new Date()) {
	const rows = await db()
		.select({ key: t.key, lockedUntil: t.lockedUntil })
		.from(t)
		.where(like(t.key, 'email:%'));
	return rows.filter((r) => r.lockedUntil && r.lockedUntil > now).map((r) => ({ email: r.key.slice(6), lockedUntil: r.lockedUntil! }));
}

/** An Admin lifts a lock early. */
export async function unlockEmail(email: string, actorId: string) {
	const key = emailKey(email);
	await db().update(t).set({ lockedUntil: null, wrongGuesses: 0, codes: 0, updatedAt: new Date() }).where(eq(t.key, key));
	await audit({ userId: actorId, table: 'sign_in_limit', recordId: key.slice(6), action: 'unlock' });
}
