/**
 * Server hooks: every request to the staff app and API passes through here.
 *
 * Purpose: one place for the cross cutting rules (who is signed in, what they may open,
 * security headers, error ids) and for starting background work when the server starts.
 *
 * Logic, in the order `handle` runs them:
 * 1. `headers`: security headers on every response, and the CSP nonce for the light and dark mode script.
 * 2. `session`: closes the sign in library's own endpoints, then loads the signed in user into
 *    `event.locals` for staff paths only (the open API at /api/v1 never reads a session).
 * 3. `bodyLimit`: refuses large request bodies from people who are not signed in (1 MB).
 * 4. `guard`: first run setup, sign in, switched off features (roster, messages), the Staff role's
 *    allow list, the Admin only areas (Settings, Locations) and the pages a demo server locks.
 * `handleError` gives unexpected errors a short id that is logged and shown, and `init` starts the
 * job queue, nightly backups, reminders, the roster jobs, site recovery and auto publish.
 *
 * See ARCHITECTURE.md (How a request flows) and docs/SECURITY-REVIEW.md for the reasons behind
 * the limits.
 */

import { building } from '$app/env';
import { auth, type SessionUser } from '#lib/server/auth.ts';
import { getSetting } from '#lib/server/settings.ts';
import { error, redirect } from '@sveltejs/kit';
import { derivativeQueueIdle, startJobs, stopJobs } from '#lib/server/jobs.ts';
import { sweepPendingDerivatives } from '#lib/server/media.ts';
import { sweepPendingPreviews } from '#lib/server/attachments.ts';
import { recoverSite, startAutoPublish } from '#lib/server/site.ts';
import { startNightlyBackups } from '#lib/server/backups.ts';
import { startReminders } from '#lib/server/reminders.ts';
import { startRoster } from '#lib/server/roster-jobs.ts';
import { isMessagesPath, isRosterPath, staffHome, staffMayOpen } from '#lib/server/staff-access.ts';
import { sequence, type Handle, type HandleServerError, type ServerInit } from '@sveltejs/kit/hooks';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { authHttpAllowed, isAuthPath } from '#lib/server/auth-paths.ts';
import { demoBlocks, demoEnabled } from '#lib/server/demo.ts';

const PUBLIC_ADMIN = ['/admin/signin', '/admin/setup', '/admin/branding/'];

/** Load the signed in user (if any) into event.locals. */
const session: Handle = async ({ event, resolve }) => {
	// The sign in library's web endpoints are closed unless listed (see auth-paths.ts).
	if (isAuthPath(event.url.pathname) && !authHttpAllowed(event.url.pathname)) {
		return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
	}
	event.locals.user = null;
	event.locals.sessionId = null;
	// The open API (/api/v1) is anonymous or keyed, so it never looks up a staff session.
	if (!building && (event.url.pathname.startsWith('/admin') || (event.url.pathname.startsWith('/api/') && !event.url.pathname.startsWith('/api/v1')))) {
		const s = await auth().api.getSession({ headers: event.request.headers });
		const u = s?.user as (SessionUser & Record<string, unknown>) | undefined;
		if (s && u && u.active) {
			event.locals.user = {
				id: u.id,
				email: u.email,
				name: u.name,
				firstName: u.firstName,
				lastName: u.lastName,
				role: u.role === 'admin' ? 'admin' : u.role === 'staff' ? 'staff' : 'user',
				canManageRoster: u.role === 'admin' || u.canManageRoster === true,
				active: true,
				image: typeof u.image === 'string' ? u.image : null,
				jobRole: typeof u.jobRole === 'string' ? u.jobRole : null
			};
			event.locals.sessionId = s.session.id;
		}
	}
	return svelteKitHandler({ event, resolve, auth: auth(), building });
};

/**
 * Requests from people who are not signed in (sign in, setup, the open API) never need a big
 * body, so anything over 1 MB is refused before it is read. Large uploads stay possible for
 * signed in staff, up to BODY_SIZE_LIMIT (security review M3, the Team, 5 December 2026).
 */
const ANON_BODY_LIMIT = 1024 * 1024;
const bodyLimit: Handle = async ({ event, resolve }) => {
	const m = event.request.method;
	if (!event.locals.user && m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS') {
		const len = event.request.headers.get('content-length');
		// Without a length the body would be streamed with no early stop, so ask for one.
		if (len === null && event.request.body) return new Response('Length required', { status: 411 });
		if (len !== null && !(Number(len) <= ANON_BODY_LIMIT)) return new Response('Request too large. Sign in first.', { status: 413 });
	}
	return resolve(event);
};

/** First run setup, sign in and Admin only areas. */
const guard: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;
	if (building || !(path === '/admin' || path.startsWith('/admin/'))) return resolve(event);

	const { setupComplete } = await getSetting('system');
	if (!setupComplete) {
		if (!path.startsWith('/admin/setup') && !path.startsWith('/admin/branding/')) redirect(303, '/admin/setup');
		return resolve(event);
	}
	if (path.startsWith('/admin/setup')) redirect(303, '/admin/signin');

	if (PUBLIC_ADMIN.some((p) => path.startsWith(p))) {
		if (path.startsWith('/admin/signin') && event.locals.user && event.request.method === 'GET') redirect(303, '/admin');
		return resolve(event);
	}
	if (!event.locals.user) {
		const next = path === '/admin' ? '' : `?next=${encodeURIComponent(path + event.url.search)}`;
		redirect(303, `/admin/signin${next}`);
	}
	// The staff roster and messages are optional (Settings, Roster and Settings, Messages); while
	// one is off its pages answer "not found" (Staff are sent to their home page instead).
	const { staffRoster: rosterOn, messages: messagesOn } = await getSetting('features');
	const closed = (!rosterOn && isRosterPath(path)) || (!messagesOn && isMessagesPath(path));
	if (closed) {
		if (event.locals.user.role === 'staff' && event.request.method === 'GET') redirect(303, staffHome(rosterOn, messagesOn));
		error(404, isRosterPath(path) ? 'The roster is switched off.' : 'Messages are switched off.');
	}
	// Staff see only the roster, messages, their profile and help. Deny by default.
	if (event.locals.user.role === 'staff' && !staffMayOpen(path)) {
		if (path === '/admin' && event.request.method === 'GET') redirect(303, staffHome(rosterOn, messagesOn));
		error(403, 'Your role can see the roster, messages, your profile and help only.');
	}
	if (path.startsWith('/admin/settings') && event.locals.user.role !== 'admin') {
		error(403, 'Only Admins can change settings.');
	}
	if (path.startsWith('/admin/locations') && event.locals.user.role !== 'admin') {
		error(403, 'Only Admins can manage locations.');
	}
	// A public demo server locks backups, email, users and sign in limits (ADR 0016).
	if (demoEnabled()) {
		const blocked = demoBlocks(path, event.request.method);
		if (blocked) error(403, blocked);
	}
	return resolve(event);
};

/**
 * The light and dark mode helper (mode-watcher) writes a small script into the page head before
 * the page shows, so it does not flash. It cannot know the page's CSP nonce, so give it the
 * nonce SvelteKit put on its own script, but only for that exact script (security review M5).
 */
const MODE_SCRIPT = '<script>(function setInitialMode(';
function nonceModeScript(html: string): string {
	if (!html.includes(MODE_SCRIPT)) return html;
	const nonce = /<script nonce="([A-Za-z0-9+/=]+)">/.exec(html)?.[1];
	return nonce ? html.replace(MODE_SCRIPT, `<script nonce="${nonce}">(function setInitialMode(`) : html;
}

const headers: Handle = async ({ event, resolve }) => {
	const res = await resolve(event, { transformPageChunk: ({ html }) => nonceModeScript(html) });
	res.headers.set('X-Content-Type-Options', 'nosniff');
	res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	if (event.url.pathname.startsWith('/admin')) res.headers.set('X-Frame-Options', 'DENY');
	return res;
};

export const handle = sequence(headers, session, bodyLimit, guard);

/**
 * Turn errors into what the error page shows. Unexpected errors are logged with a short id and shown without details, so nothing internal leaks.
 */
export const handleError: HandleServerError = ({ error: err, kind }) => {
	if (kind === 'app') return err as App.Error;
	const errorId = crypto.randomUUID().slice(0, 8);
	if (kind === 'framework' || kind === 'validation') return { ...(err as App.Error), errorId };
	console.error(`[error ${errorId}]`, err);
	return { message: 'Something went wrong on the server.', errorId };
};

/** Start the background queue (image sizes, publishing, imports), nightly backups, weekly reminders and auto publish with the server. */
export const init: ServerInit = async () => {
	if (building) return;
	// On SIGTERM (docker stop, or a restore asked for in Settings, Backups) the Node adapter closes
	// the web server, then emits this. Stop the job queue and leave, because open database
	// connections and timers would otherwise keep the process alive and the restore would never run.
	process.once('sveltekit:shutdown', () => {
		setTimeout(() => process.exit(0), 5000).unref();
		void stopJobs()
			.catch((e) => console.error('[shutdown]', e))
			.finally(() => process.exit(0));
	});
	startNightlyBackups();
	startReminders();
	startRoster();
	void startJobs()
		.then(async (b) => {
			if (b) {
				await sweepPendingDerivatives();
				await sweepPendingPreviews();
				// Images left pending with an idle queue lost their job (it failed after its retries,
				// for example while the database was busy), so queue them again every 5 minutes.
				setInterval(() => {
					void derivativeQueueIdle()
						.then((idle) => (idle ? sweepPendingDerivatives() : 0))
						.then((n) => n && console.log(`[jobs] queued ${n} images still waiting for sizes`))
						.catch((e) => console.error('[jobs]', e));
				}, 5 * 60_000).unref();
			}
			await recoverSite();
			startAutoPublish();
		})
		.catch((e) => console.error('[jobs]', e));
};
