/**
 * Contacts list (the party table: donors, lenders, borrowers). Action `create` adds a contact.
 */

import { CONTACT_KINDS, ContactRuleError, createContact, listContacts, type ContactKind } from '#lib/server/contacts.ts';
import { optStr, str } from '#lib/server/page-data.ts';
import { fail, redirect } from '@sveltejs/kit';

export async function load() {
	return { contacts: await listContacts(), kinds: CONTACT_KINDS };
}

export const actions = {
	create: async ({ request, locals }) => {
		const form = await request.formData();
		let id: number;
		try {
			id = await createContact(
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
		} catch (e) {
			if (e instanceof ContactRuleError) return fail(400, { error: e.message });
			throw e;
		}
		redirect(303, `/admin/contacts/${id}`);
	}
};
