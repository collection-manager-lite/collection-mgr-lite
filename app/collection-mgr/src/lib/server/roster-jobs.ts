/**
 * Roster background work, checked every minute: create entries for repeats, send email notices
 * (at once, or in daily or weekly summaries, as each person chose in Profile) and the day before
 * reminders. Hours and days are in the Regional time zone (Settings, Roster sets them).
 */
import { and, asc, eq, inArray, isNull, max } from 'drizzle-orm';
import { addDays, longDay, zoned } from '#lib/roster.ts';
import { db, schema } from './db';
import { sendMail } from './email';
import { config } from './env';
import { entriesOnDay, extendSeries } from './roster';
import { getSettings } from './settings';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = schema.rosterNotice;

let ticker: ReturnType<typeof setInterval> | null = null;
let lastExtend = 0;

/** Start the minute timer for roster repeats, reminders and email notices. */
export function startRoster() {
	if (ticker) return;
	ticker = setInterval(() => void rosterTick().catch((e) => console.error('[roster]', (e as Error).message)), 60_000);
	ticker.unref?.();
}

/**
 * One run of the roster timer: extend repeats and send due notices. Does nothing while the roster and messages are off.
 */
export async function rosterTick(now = new Date()) {
	// Nothing runs while the roster and messages are both switched off; waiting notices go out
	// once one is back on. Repeats and reminders need the roster.
	const { features } = await getSettings('features');
	if (!features.staffRoster && !features.messages) return;
	if (!features.staffRoster) return sendNotices(now);
	if (now.getTime() - lastExtend > 3_600_000) {
		lastExtend = now.getTime();
		await extendSeries(now);
	}
	await sendNotices(now);
	await sendReminders(now);
}

function localClock(now: Date, tz: string) {
	const parts = new Intl.DateTimeFormat('en-AU', { weekday: 'short', hour: 'numeric', hourCycle: 'h23', timeZone: tz }).formatToParts(now);
	return {
		day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.find((p) => p.type === 'weekday')?.value ?? ''),
		hour: Number(parts.find((p) => p.type === 'hour')?.value)
	};
}

function emailBody(orgName: string, firstName: string, intro: string, items: { text: string; link: string | null }[], footer: string) {
	const base = (config.origin ?? '').replace(/\/+$/, '');
	const text = `Hello ${firstName},\n\n${intro}\n\n${items.map((i) => `- ${i.text}${i.link ? `\n  ${base}${i.link}` : ''}`).join('\n')}\n\n${footer}`;
	const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#171717;line-height:1.5;padding:24px">
<p style="font-weight:600;font-size:16px;margin:0 0 16px">${esc(orgName)}</p>
<p>Hello ${esc(firstName)},</p><p>${esc(intro)}</p>
<ul>${items.map((i) => `<li>${i.link ? `<a href="${esc(base + i.link)}">${esc(i.text)}</a>` : esc(i.text)}</li>`).join('')}</ul>
<p><a href="${esc(base)}/admin/roster" style="display:inline-block;background:#1D6A85;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Open the roster</a></p>
<p style="color:#71717a;font-size:12px;margin-top:32px">${esc(footer)} Sent by Collection Manager Lite.</p></body></html>`;
	return { text, html };
}

/** Send waiting notices to each person whose choice says now is the time. */
export async function sendNotices(now = new Date()) {
	const { roster, regional, branding } = await getSettings('roster', 'regional', 'branding');
	const clock = localClock(now, regional.timeZone);
	const waiting = await db()
		.selectDistinct({ userId: n.userId })
		.from(n)
		.where(isNull(n.sentAt));
	for (const { userId } of waiting) {
		const [p] = await db()
			.select({ email: schema.user.email, firstName: schema.user.firstName, active: schema.user.active, notify: schema.user.rosterNotify })
			.from(schema.user)
			.where(eq(schema.user.id, userId));
		if (!p) continue;
		const mode = p.notify ?? roster.defaultNotify;
		const rows = await db().select().from(n).where(and(eq(n.userId, userId), isNull(n.sentAt))).orderBy(asc(n.id)).limit(200);
		if (!rows.length) continue;
		const markSent = () => db().update(n).set({ sentAt: now }).where(inArray(n.id, rows.map((r) => r.id)));
		// Turned off, or no longer active: drop what is waiting without sending it.
		if (!p.active || mode === 'off') {
			await markSent();
			continue;
		}
		if (mode !== 'immediate') {
			if (clock.hour !== roster.digestHour) continue;
			if (mode === 'weekly' && clock.day !== roster.digestDay) continue;
			const [last] = await db().select({ at: max(n.sentAt) }).from(n).where(eq(n.userId, userId));
			const gapHours = mode === 'weekly' ? 6 * 24 : 20;
			if (last?.at && now.getTime() - new Date(last.at).getTime() < gapHours * 3_600_000) continue;
		}
		const subject =
			mode === 'immediate'
				? rows.length === 1
					? rows[0].text.slice(0, 120)
					: `${rows.length} roster updates`
				: `Your ${mode} roster summary: ${rows.length} ${rows.length === 1 ? 'update' : 'updates'}`;
		const body = emailBody(branding.orgName, p.firstName, mode === 'immediate' ? 'There is news about the roster:' : `Roster news since your last ${mode} summary:`, rows, 'Change how often you get these emails in Profile, Roster emails.');
		try {
			await sendMail({ to: p.email, subject, ...body });
			await markSent();
		} catch (e) {
			console.error('[roster] could not email', p.email, (e as Error).message);
		}
	}
}

/** At the reminder hour, remind people about tomorrow's duties (once per entry). */
export async function sendReminders(now = new Date()) {
	const { roster, regional, branding } = await getSettings('roster', 'regional', 'branding');
	const tz = regional.timeZone;
	if (localClock(now, tz).hour !== roster.reminderHour) return;
	const tomorrow = addDays(zoned(now, tz).day, 1);
	const entries = await entriesOnDay(tomorrow);
	if (!entries.length) return;
	const byUser = new Map<string, typeof entries>();
	for (const e of entries) byUser.set(e.userId, [...(byUser.get(e.userId) ?? []), e]);
	for (const [userId, list] of byUser) {
		const [p] = await db()
			.select({ email: schema.user.email, firstName: schema.user.firstName, active: schema.user.active, reminder: schema.user.rosterReminder })
			.from(schema.user)
			.where(eq(schema.user.id, userId));
		if (!p?.active || !(p.reminder ?? roster.defaultReminder)) continue;
		const items = list.map((e) => ({ text: `${e.duty}, ${zoned(e.startsAt, tz).time} to ${zoned(e.endsAt, tz).time}${e.note ? ` (${e.note})` : ''}`, link: '/admin/roster?view=day&date=' + tomorrow }));
		const body = emailBody(branding.orgName, p.firstName, `A reminder that you are on duty tomorrow, ${longDay(tomorrow)}:`, items, 'Turn these reminders off in Profile, Roster emails.');
		try {
			await sendMail({ to: p.email, subject: `Tomorrow: ${list.map((e) => e.duty).join(', ')} at ${zoned(list[0].startsAt, tz).time}`, ...body });
			await db().update(schema.rosterEntry).set({ remindedAt: now }).where(inArray(schema.rosterEntry.id, list.map((e) => e.id)));
		} catch (e) {
			console.error('[roster] could not send reminder to', p.email, (e as Error).message);
		}
	}
}
