/**
 * Settings, Messages: the in-app messages switch.
 */

import { getSetting, saveSetting } from '#lib/server/settings.ts';

export async function load() {
	const features = await getSetting('features');
	return { messagesOn: features.messages, rosterOn: features.staffRoster };
}

export const actions = {
	toggle: async ({ request, locals }) => {
		const on = (await request.formData()).get('messages') === 'on';
		await saveSetting('features', { messages: on }, locals.user!.id);
		return {
			ok: on ? 'Messages switched on. Messages is now in the menu.' : 'Messages switched off. The Messages page is hidden; no message has been deleted.'
		};
	}
};
