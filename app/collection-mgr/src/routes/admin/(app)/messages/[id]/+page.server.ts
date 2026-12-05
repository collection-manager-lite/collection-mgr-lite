/**
 * One message thread. Actions reply and withdraw (own messages only).
 */

import { canManageRoster } from '#lib/roster.ts';
import { getThreadWithMessages, reply, withdraw } from '#lib/server/messages.ts';
import { RosterError } from '#lib/server/roster.ts';
import { getSettings } from '#lib/server/settings.ts';
import { error, fail } from '@sveltejs/kit';

export async function load({ params, locals }) {
	const id = Number(params.id);
	if (!Number.isInteger(id)) error(404, 'Not found');
	const { regional } = await getSettings('regional');
	try {
		return { thread: await getThreadWithMessages(locals.user!, id), manager: canManageRoster(locals.user), timeZone: regional.timeZone };
	} catch (err) {
		if (err instanceof RosterError) error(404, err.message);
		throw err;
	}
}

export const actions = {
	reply: async ({ request, locals, params }) => {
		const form = await request.formData();
		try {
			await reply(locals.user!, Number(params.id), String(form.get('body') ?? ''));
			return { ok: 'Reply sent.', sent: true };
		} catch (err) {
			if (err instanceof RosterError) return fail(400, { error: err.message });
			throw err;
		}
	},
	withdraw: async ({ request, locals }) => {
		const form = await request.formData();
		try {
			await withdraw(locals.user!, Number(form.get('id')));
			return { ok: 'Message withdrawn.' };
		} catch (err) {
			if (err instanceof RosterError) return fail(400, { error: err.message });
			throw err;
		}
	}
};
