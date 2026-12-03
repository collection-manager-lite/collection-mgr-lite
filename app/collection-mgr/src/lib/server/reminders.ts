/**
 * Weekly reminder email (Settings, Features, on at install): once a week, at
 * the day and hour chosen there, every active Admin gets a list of objects
 * waiting in Object entry for longer than the waiting time in Defaults.
 * Nothing is sent in a week with no waiting objects.
 */
import { and, asc, count, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { formatDay, type DateFormat } from '#lib/format.ts';
import { audit } from './audit';
import { db, schema } from './db';
import { sendMail } from './email';
import { config } from './env';
import { getSettings } from './settings';

const o = schema.object;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const LIST = 30;

export async function waitingObjects(waitingDays: number) {
	const where = and(inArray(o.status, ['received', 'under_review']), isNull(o.decision), sql`${o.entryDate} < (current_date - ${waitingDays}::int)`);
	const [rows, [{ total }]] = await Promise.all([
		db().select({ objectNumber: o.objectNumber, title: o.title, entryDate: o.entryDate }).from(o).where(where).orderBy(asc(o.entryDate), asc(o.objectNumber)).limit(LIST),
		db().select({ total: count() }).from(o).where(where)
	]);
	return { rows, total };
}

/** Send the reminder now. Returns how many Admins it went to (0 when nothing is waiting). */
export async function sendReminder(): Promise<number> {
	const { records, branding, regional } = await getSettings('records', 'branding', 'regional');
	const { rows, total } = await waitingObjects(records.waitingDays);
	if (total === 0) return 0;
	const admins = await db().select({ email: schema.user.email, firstName: schema.user.firstName }).from(schema.user).where(and(eq(schema.user.role, 'admin'), eq(schema.user.active, true)));
	if (!admins.length) return 0;
	const base = (config.origin ?? '').replace(/\/+$/, '');
	const listUrl = `${base}/admin/objects?attention=waiting`;
	const fmt = (d: string | null) => (d ? formatDay(d, regional.dateFormat as DateFormat) : 'no date');
	const subject = `${total} ${total === 1 ? 'object has' : 'objects have'} waited more than ${records.waitingDays} days in Object entry`;
	const lines = rows.map((r) => `${r.objectNumber}  ${r.title}  (arrived ${fmt(r.entryDate)})`);
	const more = total > rows.length ? `\nand ${total - rows.length} more.` : '';
	let sent = 0;
	for (const a of admins) {
		const text = `Hello ${a.firstName},\n\nThese objects at ${branding.orgName} have waited in Object entry for more than ${records.waitingDays} days without a decision:\n\n${lines.join('\n')}${more}\n\nSee them all: ${listUrl}\n\nAn Admin can change the day or turn this email off in Settings, Features.`;
		const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#171717;line-height:1.5;padding:24px">
<p style="font-weight:600;font-size:16px;margin:0 0 16px">${esc(branding.orgName)}</p>
<p>Hello ${esc(a.firstName)},</p><p>These objects have waited in Object entry for more than ${records.waitingDays} days without a decision:</p>
<ul>${rows.map((r) => `<li><strong>${esc(r.objectNumber)}</strong> ${esc(r.title)} <span style="color:#71717a">(arrived ${esc(fmt(r.entryDate))})</span></li>`).join('')}</ul>
${more ? `<p>and ${total - rows.length} more.</p>` : ''}
<p><a href="${esc(listUrl)}" style="display:inline-block;background:#1D6A85;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">See waiting objects</a></p>
<p style="color:#71717a;font-size:12px;margin-top:32px">An Admin can change the day or turn this email off in Settings, Features. Sent by Collection Manager Lite.</p></body></html>`;
		try {
			await sendMail({ to: a.email, subject, text, html });
			sent++;
		} catch (e) {
			console.error('[reminder] could not email', a.email, (e as Error).message);
		}
	}
	await audit({ userId: null, table: 'reminder', recordId: 'weekly', action: 'send', note: `${total} waiting objects, sent to ${sent} of ${admins.length} Admins` });
	return sent;
}

let ticker: ReturnType<typeof setInterval> | null = null;

export function startReminders() {
	if (ticker) return;
	ticker = setInterval(() => void reminderTick().catch((e) => console.error('[reminder]', e.message)), 60_000);
	ticker.unref?.();
}

export async function reminderTick(now = new Date()) {
	const { features, regional } = await getSettings('features', 'regional');
	if (!features.emailReminders) return;
	const parts = new Intl.DateTimeFormat('en-AU', { weekday: 'short', hour: 'numeric', hourCycle: 'h23', timeZone: regional.timeZone }).formatToParts(now);
	const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.find((p) => p.type === 'weekday')?.value ?? '');
	const hour = Number(parts.find((p) => p.type === 'hour')?.value);
	if (day !== features.reminderDay || hour !== features.reminderHour) return;
	// Once a week: skip if a reminder went out in the last 6 days.
	const [recent] = await db()
		.select({ id: schema.auditLog.id })
		.from(schema.auditLog)
		.where(and(eq(schema.auditLog.tableName, 'reminder'), gt(schema.auditLog.at, new Date(now.getTime() - 6 * 86_400_000))))
		.orderBy(desc(schema.auditLog.id))
		.limit(1);
	if (recent) return;
	await sendReminder();
}
