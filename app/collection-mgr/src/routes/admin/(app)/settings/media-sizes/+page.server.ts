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
		if (!(thumb.longEdge <= medium.longEdge && medium.longEdge <= large.longEdge)) return fail(400, { error: 'Thumbnail must be the smallest and large the biggest.' });
		await saveSetting(
			'mediaSizes',
			{ thumb, medium, large, stripGps: true, allowPublicOriginal: form.get('allowPublicOriginal') === 'on' },
			locals.user!.id
		);
		return { ok: 'Media sizes saved. Use "Make all sizes again" to apply them to images already uploaded.' };
	},
	regenerate: async ({ locals }) => {
		const n = await regenerateAll(locals.user!.id);
		return { ok: `Making sizes again for ${n} image${n === 1 ? '' : 's'} in the background.` };
	}
};
