/**
 * Messages inbox: threads the person started, or every thread for roster managers.
 */

import { canManageRoster } from '#lib/roster.ts';
import { listThreads } from '#lib/server/messages.ts';
import { getSettings } from '#lib/server/settings.ts';

export async function load({ locals }) {
	const { regional } = await getSettings('regional');
	return { manager: canManageRoster(locals.user), threads: await listThreads(locals.user!), timeZone: regional.timeZone };
}
