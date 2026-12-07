/**
 * Demo mode: a public demonstration server where visitors sign in with one button (ADR 0016).
 *
 * Purpose: let anyone try the staff app without an account, on a server that is put back to its
 * starting data every night, while keeping that server from being used to send email, take over
 * the demo account, or fill the disk.
 *
 * Logic: demo mode is on only when the container sets DEMO_MODE=1 and DEMO_USER_EMAIL names an
 * active user (an Admin adds that user in the usual way, normally with the User role). The sign in
 * page then shows a "Try the demo" button, which issues a sign in code on the server and uses it
 * straight away, so no email is sent and the visitor never sees the code. While demo mode is on:
 * - `sendMail` in email.ts sends nothing (sign in codes, invitations, reminders, roster notices);
 * - the pages in DEMO_CLOSED answer 403 for every request, and those in DEMO_READ_ONLY for any
 *   change (see `demoBlocks`, called from the guard in hooks.server.ts);
 * - every staff page shows a banner saying the data resets.
 * Upload size is limited separately by BODY_SIZE_LIMIT. The nightly reset itself lives outside
 * the app, in deploy/demo/reset-demo.sh.
 */

import { config } from './env';

/** Pages that are closed in demo mode, even to look at: backups hold the whole database. */
export const DEMO_CLOSED = ['/admin/settings/backups'];

/**
 * Pages that can be looked at but not changed in demo mode: mail server details, who can sign in
 * (so the demo account cannot be removed or have its email changed) and the sign in limits.
 */
export const DEMO_READ_ONLY = ['/admin/settings/email', '/admin/settings/users', '/admin/settings/security'];

const under = (path: string, prefixes: string[]) => prefixes.some((p) => path === p || path.startsWith(p + '/'));

/**
 * The message to refuse a request with in demo mode, or null when it may go ahead. Pure, so it is
 * unit tested; the caller checks that demo mode is on.
 */
export function demoBlocks(path: string, method: string): string | null {
	if (under(path, DEMO_CLOSED)) return 'This page is switched off in the demo.';
	const reading = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
	if (!reading && under(path, DEMO_READ_ONLY)) return 'This page cannot be changed in the demo.';
	return null;
}

/** True when the container switched demo mode on and named the demo account. */
export function demoEnabled(): boolean {
	return config.demoMode && config.demoUserEmail !== '';
}
