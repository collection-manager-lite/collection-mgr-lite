/**
 * New message to the roster managers' inbox (no person to person messages).
 */

import { RosterError, rosterManagers } from '#lib/server/roster.ts';
import { startThread } from '#lib/server/messages.ts';
import { fail, redirect } from '@sveltejs/kit';

export async function load({ url }) {
	return { subject: (url.searchParams.get('subject') ?? '').slice(0, 150), managerCount: (await rosterManagers()).length };
}

export const actions = {
	default: async ({ request, locals }) => {
		const form = await request.formData();
		let id: number;
		try {
			id = await startThread(locals.user!, String(form.get('subject') ?? ''), String(form.get('body') ?? ''));
		} catch (err) {
			if (err instanceof RosterError) return fail(400, { error: err.message });
			throw err;
		}
		redirect(303, `/admin/messages/${id}?saved=${encodeURIComponent('Message sent to the roster managers.')}`);
	}
};
