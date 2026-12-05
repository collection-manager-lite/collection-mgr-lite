/**
 * Settings, Media sizes: image size widths, images made at the same time, profile picture limits,
 * and Regenerate all.
 */

import { setDerivativeWorkers } from '#lib/server/jobs.ts';
import { regenerateAll } from '#lib/server/media.ts';
import { getSetting, saveSetting } from '#lib/server/settings.ts';
import { fail } from '@sveltejs/kit';

const FORMATS = ['webp', 'jpeg', 'avif'] as const;

export async function load() {
	return { sizes: await getSetting('mediaSizes') };
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const read = (name: 'thumb' | 'medium' | 'large') => {
			const longEdge = Number(form.get(`${name}-edge`));
			const f = String(form.get(`${name}-format`));
			return { longEdge, format: FORMATS.find((x) => x === f) ?? 'webp' };
		};
		const thumb = read('thumb');
		const medium = read('medium');
		const large = read('large');
		for (const s of [thumb, medium, large]) {
			if (!Number.isInteger(s.longEdge) || s.longEdge < 50 || s.longEdge > 8000) return fail(400, { error: 'Sizes must be whole numbers between 50 and 8000 pixels.' });
		}
		const workers = Number(form.get('workers'));
		if (!Number.isInteger(workers) || workers < 1 || workers > 8) return fail(400, { error: 'Images made at the same time must be a whole number from 1 to 8.' });
		const avatar = { size: Number(form.get('avatar-size')), maxUploadMb: Number(form.get('avatar-max')) };
		if (!Number.isInteger(avatar.size) || avatar.size < 64 || avatar.size > 1024) return fail(400, { error: 'Profile picture size must be a whole number from 64 to 1024 pixels.' });
		if (!Number.isInteger(avatar.maxUploadMb) || avatar.maxUploadMb < 1 || avatar.maxUploadMb > 50) return fail(400, { error: 'Largest profile picture upload must be a whole number from 1 to 50 MB.' });
		if (!(thumb.longEdge <= medium.longEdge && medium.longEdge <= large.longEdge)) return fail(400, { error: 'Thumbnail must be the smallest and large the biggest.' });
		await saveSetting(
			'mediaSizes',
			{ thumb, medium, large, stripGps: true, allowPublicOriginal: form.get('allowPublicOriginal') === 'on', workers, avatar },
			locals.user!.id
		);
		await setDerivativeWorkers(workers);
		return { ok: 'Media sizes saved. Use "Make all sizes again" to apply them to images already uploaded.' };
	},
	regenerate: async ({ locals }) => {
		const n = await regenerateAll(locals.user!.id);
		return { ok: `Making sizes again for ${n} image${n === 1 ? '' : 's'} in the background.` };
	}
};
