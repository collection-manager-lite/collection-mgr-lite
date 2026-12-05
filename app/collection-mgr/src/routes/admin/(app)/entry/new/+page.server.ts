/**
 * New object entry form: records one arrival (one receipt number) with one or more objects.
 */

import { ObjectRuleError, partyNames, recordEntry } from '#lib/server/objects.ts';
import { formContext, optDate, optInt, optStr, str } from '#lib/server/page-data.ts';
import { todayIn } from '#lib/format.ts';
import { fail, redirect } from '@sveltejs/kit';

export async function load() {
	const [ctx, parties] = await Promise.all([formContext(['object_type', 'entry_reason']), partyNames()]);
	return { ...ctx, parties, today: todayIn(ctx.display.timeZone) };
}

export const actions = {
	default: async ({ request, locals }) => {
		const form = await request.formData();
		const titles = form.getAll('title').map(String);
		const descriptions = form.getAll('description').map(String);
		const types = form.getAll('objectTypeId').map(String);
		const kind = str(form, 'partyKind');
		let created;
		try {
			created = await recordEntry(
				{
					party: {
						name: str(form, 'partyName'),
						kind: kind === 'organisation' || kind === 'unknown' ? kind : 'person',
						email: optStr(form, 'partyEmail'),
						phone: optStr(form, 'partyPhone')
					},
					entryDate: optDate(form, 'entryDate') ?? '',
					entryReasonId: optInt(form, 'entryReasonId'),
					entryNote: optStr(form, 'entryNote'),
					locationId: optInt(form, 'locationId'),
					objects: titles.map((t, i) => ({
						title: t,
						description: descriptions[i] || null,
						objectTypeId: types[i] ? Number(types[i]) : null
					}))
				},
				locals.user!.id
			);
		} catch (err) {
			if (err instanceof ObjectRuleError) return fail(400, { error: err.message });
			throw err;
		}
		const first = created.objects[0];
		const msg = created.objects.length === 1 ? `Recorded ${first.objectNumber}, receipt ${created.receipt}.` : `Recorded ${created.objects.length} objects on receipt ${created.receipt}.`;
		redirect(303, created.objects.length === 1 ? `/admin/objects/${first.objectNumber}?saved=${encodeURIComponent(msg)}` : `/admin/entry?saved=${encodeURIComponent(msg)}`);
	}
};
