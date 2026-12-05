import { building } from '$app/env';
import { auth, type SessionUser } from '#lib/server/auth.ts';
import { getSetting } from '#lib/server/settings.ts';
import { error, redirect } from '@sveltejs/kit';
import { startJobs } from '#lib/server/jobs.ts';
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
	return resolve(event);
};

const headers: Handle = async ({ event, resolve }) => {
	const res = await resolve(event);
	res.headers.set('X-Content-Type-Options', 'nosniff');
	res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	if (event.url.pathname.startsWith('/admin')) res.headers.set('X-Frame-Options', 'DENY');
	return res;
};

export const handle = sequence(headers, session, guard);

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
	startNightlyBackups();
	startReminders();
	startRoster();
	void startJobs()
		.then(async (b) => {
			if (b) {
				await sweepPendingDerivatives();
				await sweepPendingPreviews();
			}
			await recoverSite();
			startAutoPublish();
		})
		.catch((e) => console.error('[jobs]', e));
};
