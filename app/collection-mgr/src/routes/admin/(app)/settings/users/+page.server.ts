/**
 * Settings, Users: add users (with an invitation email), change role, roster permission, profile
 * and active state (lockout rules in user-rules.ts), and resend invitations.
 */

import { invitationEmail, sendMail } from '#lib/server/email.ts';
import { getSetting } from '#lib/server/settings.ts';
import { profileFromForm, updateProfile } from '#lib/server/profiles.ts';
import { createUser, getUser, listUsers, markInvited, updateUser, UserRuleError } from '#lib/server/users.ts';
import { asRole, validateNewUser, type Role } from '#lib/server/user-rules.ts';
import { fail } from '@sveltejs/kit';

export async function load() {
	const [users, regional, sizes, features] = await Promise.all([listUsers(), getSetting('regional'), getSetting('mediaSizes'), getSetting('features')]);
	return {
		users: users.map((u) => ({
			id: u.id,
			firstName: u.firstName,
			lastName: u.lastName,
			email: u.email,
			role: u.role,
			canManageRoster: u.canManageRoster,
			active: u.active,
			image: u.image,
			jobRole: u.jobRole,
			bio: u.bio,
			lastSignInAt: u.lastSignInAt?.toISOString() ?? null
		})),
		timeZone: regional.timeZone,
		dateFormat: regional.dateFormat,
		maxUploadMb: sizes.avatar.maxUploadMb,
		// Manage Roster also decides who reads the roster managers' inbox, so it shows for either.
		rosterOn: features.staffRoster || features.messages
	};
}

async function sendInvite(url: URL, to: string, firstName: string, invitedBy: string) {
	try {
		await sendMail(await invitationEmail(to, firstName, invitedBy, `${url.origin}/admin/signin`));
		return null;
	} catch (err) {
		return (err as Error).message;
	}
}

export const actions = {
	add: async ({ request, locals, url }) => {
		const form = await request.formData();
		const input = {
			firstName: String(form.get('firstName') ?? ''),
			lastName: String(form.get('lastName') ?? ''),
			email: String(form.get('email') ?? ''),
			role: String(form.get('role') ?? 'user')
		};
		const errors = validateNewUser(input);
		if (Object.keys(errors).length) return fail(400, { error: Object.values(errors).join(' ') });
		try {
			const u = await createUser({ ...input, role: input.role as Role, canManageRoster: form.get('canManageRoster') === 'on' }, locals.user!.id);
			const problem = await sendInvite(url, u.email, u.firstName, locals.user!.name);
			if (problem) return { ok: `${u.firstName} was added, but the invitation email failed: ${problem}`, added: true };
			return { ok: `${u.firstName} was added and an invitation email is on its way.`, added: true };
		} catch (err) {
			if (err instanceof UserRuleError) return fail(400, { error: err.message });
			throw err;
		}
	},

	update: async ({ request, locals }) => {
		const form = await request.formData();
		const role = asRole(form.get('role'));
		const id = String(form.get('id'));
		try {
			await updateUser(
				id,
				{
					firstName: String(form.get('firstName') ?? ''),
					lastName: String(form.get('lastName') ?? ''),
					role,
					active: form.get('active') === 'on',
					canManageRoster: form.get('canManageRoster') === 'on'
				},
				locals.user!.id
			);
			await updateProfile(id, profileFromForm(form, { names: false }), locals.user!.id);
			return { ok: 'User saved.' };
		} catch (err) {
			if (err instanceof UserRuleError) return fail(400, { error: err.message });
			throw err;
		}
	},

	resend: async ({ request, locals, url }) => {
		const form = await request.formData();
		const u = await getUser(String(form.get('id')));
		if (!u || !u.active) return fail(400, { error: 'That user is not active.' });
		const problem = await sendInvite(url, u.email, u.firstName, locals.user!.name);
		if (problem) return fail(400, { error: `The invitation could not be sent: ${problem}` });
		await markInvited(u.id);
		return { ok: `Invitation sent again to ${u.email}.` };
	}
};
