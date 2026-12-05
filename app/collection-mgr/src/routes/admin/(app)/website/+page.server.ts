/**
 * Website page: build status and history. Actions queue a publish and (Admin only) roll back to
 * the previous build.
 */

import { displaySettings } from '#lib/server/page-data.ts';
import { requestPublish, rollback, siteStatus, SiteRuleError } from '#lib/server/site.ts';
import { fail } from '@sveltejs/kit';

export async function load() {
	const [status, display] = await Promise.all([siteStatus(), displaySettings()]);
	return { status, display };
}

export const actions = {
	publish: async ({ locals }) => {
		try {
			await requestPublish(locals.user!.id);
		} catch (e) {
			if (e instanceof SiteRuleError) return fail(400, { error: e.message });
			throw e;
		}
		return { ok: 'Publishing started. This page updates when it is done.' };
	},
	rollback: async ({ locals }) => {
		if (locals.user!.role !== 'admin') return fail(403, { error: 'Only Admins can go back to an earlier version.' });
		try {
			await rollback(locals.user!.id);
		} catch (e) {
			if (e instanceof SiteRuleError) return fail(400, { error: e.message });
			throw e;
		}
		return { ok: 'The website is back to the earlier version.' };
	}
};
