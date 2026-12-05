/**
 * Weekly reminder email (Settings, Features, on at install): once a week, at
 * the day and hour chosen there, every active Admin gets a list of objects
 * waiting in Object entry for longer than the waiting time in Defaults.
 * The same email lists loans due back soon or overdue (Settings, Loans).
 * Nothing is sent in a week with nothing to list.
 */
import { and, asc, count, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { formatDay, type DateFormat } from '#lib/format.ts';
import { audit } from './audit';
import { db, schema } from './db';
import { sendMail } from './email';
import { config } from './env';
import { getSettings } from './settings';
import { notBorrowedSql } from './loan-sql';
import { loansDue } from './loans';

const o = schema.object;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const LIST = 30;

/** Objects waiting in Object entry longer than `waitingDays` with no decision, oldest first, plus the total. */
export async function waitingObjects(waitingDays: number) {
	const where = and(inArray(o.status, ['received', 'under_review']), isNull(o.decision), notBorrowedSql(o.id), sql`${o.entryDate} < (current_date - ${waitingDays}::int)`);
	const [rows, [{ total }]] = await Promise.all([
		db().select({ objectNumber: o.objectNumber, title: o.title, entryDate: o.entryDate }).from(o).where(where).orderBy(asc(o.entryDate), asc(o.objectNumber)).limit(LIST),
		db().select({ total: count() }).from(o).where(where)
	]);
	return { rows, total };
}

/** Send the reminder now. Returns how many Admins it went to (0 when there is nothing to list). */
export async function sendReminder(): Promise<number> {
	const { records, branding, regional, loans } = await getSettings('records', 'branding', 'regional', 'loans');
	const { rows, total } = await waitingObjects(records.waitingDays);
	const due = loans.includeInReminder ? (await loansDue()).rows : [];
	if (total === 0 && due.length === 0) return 0;
	const admins = await db().select({ email: schema.user.email, firstName: schema.user.firstName }).from(schema.user).where(and(eq(schema.user.role, 'admin'), eq(schema.user.active, true)));
	if (!admins.length) return 0;
	const base = (config.origin ?? '').replace(/\/+$/, '');
	const listUrl = `${base}/admin/objects?attention=waiting`;
	const loansUrl = (d: string) => `${base}/admin/loans?tab=${d}`;
	const fmt = (d: string | null) => (d ? formatDay(d, regional.dateFormat as DateFormat) : 'no date');
	const overdue = due.filter((d) => d.overdue).length;
	const subjectParts: string[] = [];
	if (total) subjectParts.push(`${total} ${total === 1 ? 'object has' : 'objects have'} waited more than ${records.waitingDays} days in Object entry`);
	if (due.length) subjectParts.push(overdue ? `${overdue} ${overdue === 1 ? 'loan is' : 'loans are'} overdue` : `${due.length} ${due.length === 1 ? 'loan is' : 'loans are'} due back soon`);
	const subject = subjectParts.join('; ');
	const lines = rows.map((r) => `${r.objectNumber}  ${r.title}  (arrived ${fmt(r.entryDate)})`);
	const more = total > rows.length ? `\nand ${total - rows.length} more.` : '';
	const loanLine = (d: (typeof due)[number]) =>
		`${d.loanNumber}  ${d.direction === 'out' ? 'lent to' : 'borrowed from'} ${d.partyName}  (${d.overdue ? 'overdue since' : 'due back'} ${fmt(d.dueDate)})`;
	const loanText = due.length
		? `\n\nLoans due back within ${loans.dueSoonDays} days or overdue:\n\n${due.map(loanLine).join('\n')}\n\nSee loans: ${loansUrl(due[0].direction)}`
		: '';
	const loanHtml = due.length
		? `<p>Loans due back within ${loans.dueSoonDays} days or overdue:</p>
<ul>${due.map((d) => `<li><strong>${esc(d.loanNumber)}</strong> ${d.direction === 'out' ? 'lent to' : 'borrowed from'} ${esc(d.partyName)} <span style="color:${d.overdue ? '#b45309' : '#71717a'}">(${d.overdue ? 'overdue since' : 'due back'} ${esc(fmt(d.dueDate))})</span></li>`).join('')}</ul>
<p><a href="${esc(loansUrl(due[0].direction))}" style="display:inline-block;background:#1D6A85;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">See loans</a></p>`
		: '';
	let sent = 0;
	for (const a of admins) {
		const waitingText = total
			? `These objects at ${branding.orgName} have waited in Object entry for more than ${records.waitingDays} days without a decision:\n\n${lines.join('\n')}${more}\n\nSee them all: ${listUrl}`
			: '';
		const text = `Hello ${a.firstName},\n\n${waitingText}${loanText}\n\nAn Admin can change the day or turn this email off in Settings, Features, and the loan part in Settings, Loans.`;
		const waitingHtml = total
			? `<p>These objects have waited in Object entry for more than ${records.waitingDays} days without a decision:</p>
<ul>${rows.map((r) => `<li><strong>${esc(r.objectNumber)}</strong> ${esc(r.title)} <span style="color:#71717a">(arrived ${esc(fmt(r.entryDate))})</span></li>`).join('')}</ul>
${more ? `<p>and ${total - rows.length} more.</p>` : ''}
<p><a href="${esc(listUrl)}" style="display:inline-block;background:#1D6A85;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">See waiting objects</a></p>`
			: '';
		const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#171717;line-height:1.5;padding:24px">
<p style="font-weight:600;font-size:16px;margin:0 0 16px">${esc(branding.orgName)}</p>
<p>Hello ${esc(a.firstName)},</p>${waitingHtml}${loanHtml}
<p style="color:#71717a;font-size:12px;margin-top:32px">An Admin can change the day or turn this email off in Settings, Features, and the loan part in Settings, Loans. Sent by Collection Manager Lite.</p></body></html>`;
		try {
			await sendMail({ to: a.email, subject, text, html });
			sent++;
		} catch (e) {
			console.error('[reminder] could not email', a.email, (e as Error).message);
		}
	}
	await audit({ userId: null, table: 'reminder', recordId: 'weekly', action: 'send', note: `${total} waiting objects, ${due.length} loans due, sent to ${sent} of ${admins.length} Admins` });
	return sent;
}

let ticker: ReturnType<typeof setInterval> | null = null;

/** Start the minute timer for the weekly reminder email. */
export function startReminders() {
	if (ticker) return;
	ticker = setInterval(() => void reminderTick().catch((e) => console.error('[reminder]', e.message)), 60_000);
	ticker.unref?.();
}

/** Send the weekly reminder if it is switched on and it is the chosen day and hour in the Regional time zone. */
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
