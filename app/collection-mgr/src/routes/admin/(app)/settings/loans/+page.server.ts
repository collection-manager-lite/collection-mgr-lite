/**
 * Settings, Loans: due soon days and the loan agreement wording.
 */

import { getSetting, saveSetting } from '#lib/server/settings.ts';
import { fail } from '@sveltejs/kit';

export async function load() {
	return { loans: await getSetting('loans') };
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const dueSoonDays = Number(form.get('dueSoonDays'));
		if (!Number.isInteger(dueSoonDays) || dueSoonDays < 1 || dueSoonDays > 365) return fail(400, { error: 'Due soon must be between 1 and 365 days.' });
		const agreementTitle = String(form.get('agreementTitle') ?? '').trim().slice(0, 120);
		if (!agreementTitle) return fail(400, { error: 'Give the agreement a heading.' });
		await saveSetting(
			'loans',
			{
				dueSoonDays,
				includeInReminder: form.get('includeInReminder') === 'on',
				creditLineTemplate: String(form.get('creditLineTemplate') ?? '').trim().slice(0, 300),
				agreementTitle,
				agreementTerms: String(form.get('agreementTerms') ?? '').trim().slice(0, 20000)
			},
			locals.user!.id
		);
		return { ok: 'Loan settings saved.' };
	}
};
