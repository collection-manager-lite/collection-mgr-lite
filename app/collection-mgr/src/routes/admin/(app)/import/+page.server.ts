import { createBatch, currentFields, ImportRuleError, MAX_ROWS, recentBatches } from '#lib/server/import.ts';
import { displaySettings } from '#lib/server/page-data.ts';
import { fail, redirect } from '@sveltejs/kit';

export async function load() {
	const [batches, fields, display] = await Promise.all([recentBatches(), currentFields(), displaySettings()]);
	return { batches, fields: fields.map((f) => ({ header: f.header, hint: f.hint, required: f.requiredFor ?? [] })), display, maxRows: MAX_ROWS };
}

export const actions = {
	upload: async ({ request, locals }) => {
		const form = await request.formData();
		const file = form.get('file');
		const mode = form.get('mode') === 'accessioned' ? 'accessioned' : 'received';
		let id: number;
		try {
			id = await createBatch(file as File, mode, locals.user!.id);
		} catch (e) {
			if (e instanceof ImportRuleError) return fail(400, { error: e.message });
			throw e;
		}
		redirect(303, `/admin/import/${id}`);
	}
};
