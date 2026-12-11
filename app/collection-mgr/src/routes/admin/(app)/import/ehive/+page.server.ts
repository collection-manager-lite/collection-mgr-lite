/**
 * Import from eHive, start page (Admins only): upload the CSV report made in eHive to create an
 * import batch, then map its columns on the batch page. See plans/ehive-importer-design.md.
 */

import { ImportRuleError, recentBatches } from '#lib/server/import.ts';
import { createEhiveBatch, MAX_EHIVE_MB } from '#lib/server/import-ehive.ts';
import { MAX_JSON_OBJECTS } from '#lib/server/import-json.ts';
import { displaySettings } from '#lib/server/page-data.ts';
import { error, fail, redirect } from '@sveltejs/kit';

export async function load({ locals }) {
	if (locals.user?.role !== 'admin') error(403, 'Only Admins can import from eHive, because it can add user fields.');
	const [batches, display] = await Promise.all([recentBatches(20, 'ehive'), displaySettings()]);
	return { batches, display, maxRecords: MAX_JSON_OBJECTS, maxMb: MAX_EHIVE_MB };
}

export const actions = {
	upload: async ({ request, locals }) => {
		if (locals.user?.role !== 'admin') error(403, 'Only Admins can import from eHive.');
		const form = await request.formData();
		let id: number;
		try {
			id = await createEhiveBatch(form.get('file') as File, locals.user!.id);
		} catch (e) {
			if (e instanceof ImportRuleError) return fail(400, { error: e.message });
			throw e;
		}
		redirect(303, `/admin/import/ehive/${id}`);
	}
};
