/**
 * JSON objects import start page: upload a file made by Export JSON to create an import batch.
 */

import { createJsonBatch, ImportRuleError, recentBatches } from '#lib/server/import.ts';
import { MAX_JSON_MB, MAX_JSON_OBJECTS } from '#lib/server/import-json.ts';
import { displaySettings } from '#lib/server/page-data.ts';
import { fail, redirect } from '@sveltejs/kit';

export async function load() {
	const [batches, display] = await Promise.all([recentBatches(20, 'json'), displaySettings()]);
	return { batches: batches.filter((b) => b.mode === 'json'), display, maxObjects: MAX_JSON_OBJECTS, maxMb: MAX_JSON_MB };
}

export const actions = {
	upload: async ({ request, locals }) => {
		const form = await request.formData();
		let id: number;
		try {
			id = await createJsonBatch(form.get('file') as File, locals.user!.id);
		} catch (e) {
			if (e instanceof ImportRuleError) return fail(400, { error: e.message });
			throw e;
		}
		redirect(303, `/admin/import/${id}`);
	}
};
