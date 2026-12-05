/**
 * Unavailable time: people add their own, roster managers anyone's.
 */

import { canManageRoster } from '#lib/roster.ts';
import { RosterError, rosterPeople } from '#lib/server/roster.ts';
import { addUnavailable, listUnavailable, parseUnavailableForm, retireUnavailable, updateUnavailable } from '#lib/server/unavailability.ts';
import { fail } from '@sveltejs/kit';

export async function load({ locals, url }) {
	const viewer = locals.user!;
	const manager = canManageRoster(viewer);
	const personId = manager ? url.searchParams.get('person') || null : null;
	const past = url.searchParams.get('past') === '1';
	const [rows, people] = await Promise.all([listUnavailable(viewer, personId, past), manager ? rosterPeople() : Promise.resolve([])]);
	return {
		manager,
		personId,
		past,
		rows,
		people: people.map((p) => ({ id: p.id, name: `${p.firstName} ${p.lastName}` }))
	};
}

async function run(fn: () => Promise<unknown>, ok: string) {
	try {
		await fn();
		return { ok };
	} catch (err) {
		if (err instanceof RosterError) return fail(400, { error: err.message });
		throw err;
	}
}

export const actions = {
	add: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => addUnavailable(parseUnavailableForm(form, locals.user!), locals.user!), 'Unavailable time saved.');
	},
	update: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => updateUnavailable(Number(form.get('id')), parseUnavailableForm(form, locals.user!), locals.user!), 'Unavailable time saved.');
	},
	remove: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => retireUnavailable(Number(form.get('id')), locals.user!), 'Unavailable time removed.');
	}
};
