/**
 * JSON stories import start page: upload a stories file to create an import batch.
 */

import { createStoriesBatch, ImportRuleError, recentBatches } from '#lib/server/import.ts';
import { MAX_STORIES, MAX_STORIES_MB } from '#lib/server/import-stories.ts';
import { displaySettings } from '#lib/server/page-data.ts';
import { fail, redirect } from '@sveltejs/kit';

export async function load() {
	const [batches, display] = await Promise.all([recentBatches(20, 'stories'), displaySettings()]);
	return { batches: batches.filter((b) => b.mode === 'stories'), display, maxStories: MAX_STORIES, maxMb: MAX_STORIES_MB };
}

export const actions = {
	upload: async ({ request, locals }) => {
		const form = await request.formData();
		let id: number;
		try {
			id = await createStoriesBatch(form.get('file') as File, locals.user!.id);
		} catch (e) {
			if (e instanceof ImportRuleError) return fail(400, { error: e.message });
			throw e;
		}
		redirect(303, `/admin/import/${id}`);
	}
};
