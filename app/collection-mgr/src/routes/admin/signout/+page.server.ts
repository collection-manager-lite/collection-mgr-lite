/**
 * Sign out: ends the session and returns to sign in.
 */

import { auth } from '#lib/server/auth.ts';
import { redirect } from '@sveltejs/kit';

export function load() {
	redirect(303, '/admin');
}

export const actions = {
	default: async ({ request }) => {
		await auth().api.signOut({ headers: request.headers });
		redirect(303, '/admin/signin');
	}
};
