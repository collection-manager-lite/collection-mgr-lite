import { getSettings, saveSetting } from '#lib/server/settings.ts';
import { fail } from '@sveltejs/kit';

export async function load() {
	const { website, branding } = await getSettings('website', 'branding');
	return { website, orgName: branding.orgName };
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const text = (k: string, max: number) => String(form.get(k) ?? '').trim().slice(0, max);
		const siteUrl = text('siteUrl', 300).replace(/\/+$/, '');
		if (siteUrl) {
			try {
				const u = new URL(siteUrl);
				if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error();
			} catch {
				return fail(400, { error: 'Website address must start with https:// (for example https://collection.example.org).' });
			}
		}
		const featuredCount = Math.round(Number(form.get('featuredCount')));
		if (!Number.isFinite(featuredCount) || featuredCount < 0 || featuredCount > 48)
			return fail(400, { error: 'Featured objects must be between 0 and 48.' });
		await saveSetting(
			'website',
			{
				siteUrl,
				tagline: text('tagline', 200),
				introText: text('introText', 5000),
				aboutTitle: text('aboutTitle', 60) || 'About',
				aboutText: text('aboutText', 20000),
				featuredCount,
				gridDensity: form.get('gridDensity') === 'compact' ? 'compact' : 'comfortable',
				imagePosition: form.get('imagePosition') === 'top' ? 'top' : 'left',
				showDisplayLocation: form.get('showDisplayLocation') === 'on'
			},
			locals.user!.id
		);
		return { ok: 'Website settings saved. They show on the website after the next publish.' };
	}
};
