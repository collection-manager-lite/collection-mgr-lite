/**
 * New loan form (out or in, from the `direction` parameter).
 */

import { contactOptions } from '#lib/server/contacts.ts';
import { createLoan, LoanRuleError, type LoanDirection } from '#lib/server/loans.ts';
import { displaySettings } from '#lib/server/page-data.ts';
import { fail, redirect } from '@sveltejs/kit';
import { loanInput } from '../loan-input.ts';

export async function load({ url }) {
	const direction: LoanDirection = url.searchParams.get('direction') === 'in' ? 'in' : 'out';
	const party = Number(url.searchParams.get('party')) || null;
	const [contacts, display] = await Promise.all([contactOptions(), displaySettings()]);
	return { direction, contacts, display, party: contacts.some((c) => c.id === party) ? party : null };
}

export const actions = {
	default: async ({ request, url, locals }) => {
		const form = await request.formData();
		const direction: LoanDirection = url.searchParams.get('direction') === 'in' ? 'in' : 'out';
		let id: number;
		try {
			id = (await createLoan(direction, loanInput(form), locals.user!.id)).id;
		} catch (e) {
			if (e instanceof LoanRuleError) return fail(400, { error: e.message });
			throw e;
		}
		redirect(303, `/admin/loans/${id}`);
	}
};
