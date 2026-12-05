/**
 * A person's own profile (avatar menu): picture, job role and bio, roster email notices and the
 * private calendar feed link.
 */

import { getSettings } from '#lib/server/settings.ts';
import { profileFromForm, updateProfile } from '#lib/server/profiles.ts';
import { resetFeedToken, stopFeed } from '#lib/server/roster-feed.ts';
import { audit } from '#lib/server/audit.ts';
import { db, schema } from '#lib/server/db.ts';
import { getUser, UserRuleError } from '#lib/server/users.ts';
import { error, fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';

const NOTIFY = ['off', 'immediate', 'daily', 'weekly'] as const;

export async function load({ locals }) {
	const [u, { mediaSizes, roster, features }] = await Promise.all([getUser(locals.user!.id), getSettings('mediaSizes', 'roster', 'features')]);
	if (!u) error(404, 'User not found');
	return {
		profile: {
			id: u.id,
			firstName: u.firstName,
			lastName: u.lastName,
			email: u.email,
			role: u.role,
			image: u.image,
			jobRole: u.jobRole,
			bio: u.bio
		},
		rosterOn: features.staffRoster,
		messagesOn: features.messages,
		roster: {
			notify: u.rosterNotify ?? roster.defaultNotify,
			reminder: u.rosterReminder ?? roster.defaultReminder,
			hasFeed: !!u.calendarFeedHash,
			feedsAllowed: roster.calendarFeeds,
			digestHour: roster.digestHour,
			digestDay: roster.digestDay,
			reminderHour: roster.reminderHour
		},
		maxUploadMb: mediaSizes.avatar.maxUploadMb
	};
}

export const actions = {
	// Everyone edits only their own profile here; Admins edit others in Settings, Users.
	save: async ({ request, locals }) => {
		const form = await request.formData();
		try {
			await updateProfile(locals.user!.id, profileFromForm(form, { names: true }), locals.user!.id);
			return { ok: 'Profile saved.' };
		} catch (err) {
			if (err instanceof UserRuleError) return fail(400, { error: err.message });
			throw err;
		}
	},
	rosterEmails: async ({ request, locals }) => {
		const { features } = await getSettings('features');
		if (!features.staffRoster && !features.messages) return fail(400, { error: 'The roster and messages are switched off.' });
		const form = await request.formData();
		const notify = String(form.get('notify'));
		if (!NOTIFY.includes(notify as (typeof NOTIFY)[number])) return fail(400, { error: 'Choose how often to get roster emails.' });
		const reminder = form.get('reminder') === 'on';
		await db()
			.update(schema.user)
			.set({ rosterNotify: notify as (typeof NOTIFY)[number], rosterReminder: reminder })
			.where(eq(schema.user.id, locals.user!.id));
		await audit({ userId: locals.user!.id, table: 'user', recordId: locals.user!.id, action: 'update', note: `Roster emails: ${notify}, reminder ${reminder ? 'on' : 'off'}` });
		return { ok: 'Roster email choices saved.' };
	},
	feed: async ({ request, locals, url }) => {
		const { roster, features } = await getSettings('roster', 'features');
		if (!features.staffRoster) return fail(400, { error: 'The roster is switched off.' });
		if (!roster.calendarFeeds) return fail(400, { error: 'Calendar feed links are turned off in Settings, Roster.' });
		const form = await request.formData();
		if (form.get('stop') === '1') {
			await stopFeed(locals.user!.id);
			return { ok: 'Calendar link turned off.' };
		}
		const token = await resetFeedToken(locals.user!.id);
		return { ok: 'New calendar link made.', feedUrl: `${url.origin}/api/roster-feed/${token}.ics` };
	}
};
