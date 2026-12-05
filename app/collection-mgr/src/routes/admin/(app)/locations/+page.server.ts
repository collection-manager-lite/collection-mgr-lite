/**
 * Locations (Admin only, enforced in hooks.server.ts): the location tree with object counts.
 * Actions create, update, retire, restore and reorder locations.
 */

import { LOCATION_KINDS, flatten } from '#lib/server/location-tree.ts';
import {
	createLocation,
	locationTree,
	LocationRuleError,
	moveLocation,
	setLocationActive,
	updateLocation,
	type LocationInput
} from '#lib/server/locations.ts';
import { getSetting } from '#lib/server/settings.ts';
import { objectCountsByLocation } from '#lib/server/objects.ts';
import { fail } from '@sveltejs/kit';

export async function load({ url }) {
	const showRetired = url.searchParams.get('retired') === '1';
	const tree = await locationTree(showRetired);
	const { intakeLocationId } = await getSetting('records');
	const counts = await objectCountsByLocation();
	return { rows: flatten(tree), showRetired, intakeLocationId, kinds: LOCATION_KINDS, counts };
}

const KIND_VALUES = new Set<string>(LOCATION_KINDS.map((k) => k.value));

function readInput(form: FormData): LocationInput {
	const kind = String(form.get('kind') ?? 'room');
	const parent = String(form.get('parentId') ?? '');
	return {
		code: String(form.get('code') ?? ''),
		name: String(form.get('name') ?? ''),
		kind: (KIND_VALUES.has(kind) ? kind : 'room') as LocationInput['kind'],
		parentId: parent ? Number(parent) : null,
		description: String(form.get('description') ?? ''),
		isPublicDisplay: form.get('isPublicDisplay') === 'on'
	};
}

async function run(fn: () => Promise<unknown>, ok: string) {
	try {
		await fn();
		return { ok };
	} catch (err) {
		if (err instanceof LocationRuleError) return fail(400, { error: err.message });
		throw err;
	}
}

export const actions = {
	create: async ({ request, locals }) => {
		const input = readInput(await request.formData());
		return run(() => createLocation(input, locals.user!.id), `Added ${input.name.trim()}.`);
	},
	update: async ({ request, locals }) => {
		const form = await request.formData();
		const input = readInput(form);
		return run(() => updateLocation(Number(form.get('id')), input, locals.user!.id), 'Location saved.');
	},
	retire: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => setLocationActive(Number(form.get('id')), false, locals.user!.id), 'Location retired.');
	},
	restore: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => setLocationActive(Number(form.get('id')), true, locals.user!.id), 'Location restored.');
	},
	move: async ({ request, locals }) => {
		const form = await request.formData();
		const dir = form.get('direction') === 'up' ? 'up' : 'down';
		return run(() => moveLocation(Number(form.get('id')), dir, locals.user!.id), 'Order changed.');
	}
};
