/**
 * Printable loan agreement. Action `printed` records the print in the change history.
 */

import { audit } from '#lib/server/audit.ts';
import { getLoan } from '#lib/server/loans.ts';
import { publicMarkdown } from '#lib/server/markdown.ts';
import { getSettings } from '#lib/server/settings.ts';
import { error, redirect } from '@sveltejs/kit';

/** A print ready loan agreement, laid out for A4 or Letter paper or Save as PDF. */
export async function load({ params, locals }) {
	if (!locals.user) redirect(303, '/admin/signin');
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(404, 'Loan not found');
	const rec = await getLoan(id);
	if (!rec) error(404, 'Loan not found');
	const { loans, regional, branding } = await getSettings('loans', 'regional', 'branding');
	return {
		...rec,
		title: loans.agreementTitle,
		terms: publicMarkdown(loans.agreementTerms),
		conditions: publicMarkdown(rec.loan.conditions),
		org: { name: branding.orgName, hasLogo: !!branding.logoLight, footer: branding.footerText },
		dateFormat: regional.dateFormat,
		units: regional.units
	};
}

export const actions = {
	/** Record that the agreement was printed, for the loan's history. */
	printed: async ({ params, locals }) => {
		if (!locals.user) error(401, 'Sign in first.');
		await audit({ userId: locals.user.id, table: 'loan', recordId: Number(params.id), action: 'print-agreement' });
		return {};
	}
};
