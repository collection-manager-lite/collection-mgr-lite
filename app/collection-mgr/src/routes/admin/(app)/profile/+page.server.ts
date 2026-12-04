import { getSetting } from '#lib/server/settings.ts';
import { profileFromForm, updateProfile } from '#lib/server/profiles.ts';
import { getUser, UserRuleError } from '#lib/server/users.ts';
import { error, fail } from '@sveltejs/kit';

export async function load({ locals }) {
	const [u, sizes] = await Promise.all([getUser(locals.user!.id), getSetting('mediaSizes')]);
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
		maxUploadMb: sizes.avatar.maxUploadMb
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
	}
};
