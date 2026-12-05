/**
 * One contact with the objects and loans linked to it. Actions save, retire and restore.
 */

import { CONTACT_KINDS, ContactRuleError, getContact, setContactActive, updateContact, type ContactKind } from '#lib/server/contacts.ts';
import { loansForParty } from '#lib/server/loans.ts';
import { displaySettings, optStr, str } from '#lib/server/page-data.ts';
import { error, fail } from '@sveltejs/kit';

function contactId(params: { id: string }) {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(404, 'Contact not found');
	return id;
}

export async function load({ params }) {
	const id = contactId(params);
	const rec = await getContact(id);
	if (!rec) error(404, 'Contact not found');
	const [loans, display] = await Promise.all([loansForParty(id), displaySettings()]);
	return { ...rec, loans, display, kinds: CONTACT_KINDS };
}

async function run(fn: () => Promise<string>) {
	try {
		return { ok: await fn() };
	} catch (e) {
		if (e instanceof ContactRuleError) return fail(400, { error: e.message });
		throw e;
	}
}

export const actions = {
	save: async ({ request, params, locals }) => {
		const form = await request.formData();
		return run(async () => {
			const changed = await updateContact(
				contactId(params),
				{
					name: str(form, 'name'),
					kind: str(form, 'kind') as ContactKind,
					email: optStr(form, 'email'),
					phone: optStr(form, 'phone'),
					address: optStr(form, 'address'),
					notes: optStr(form, 'notes')
				},
				locals.user!.id
			);
			return changed ? 'Contact saved.' : 'Nothing changed.';
		});
	},
	retire: async ({ params, locals }) =>
		run(async () => {
			await setContactActive(contactId(params), false, locals.user!.id);
			return 'Contact retired. It stays on old records.';
		}),
	restore: async ({ params, locals }) =>
		run(async () => {
			await setContactActive(contactId(params), true, locals.user!.id);
			return 'Contact restored.';
		})
};
