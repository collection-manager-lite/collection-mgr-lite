/**
 * Settings, Branding: organisation name, colours (checked for contrast) and logos.
 */

import { isHexColour } from '#lib/branding.ts';
import { saveLogo } from '#lib/server/branding-files.ts';
import { getSetting, saveSetting } from '#lib/server/settings.ts';
import { fail } from '@sveltejs/kit';

export async function load() {
	return { branding: await getSetting('branding') };
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const orgName = String(form.get('orgName') ?? '').trim();
		const initials = String(form.get('initials') ?? '').trim().slice(0, 3).toUpperCase();
		const headerColour = String(form.get('headerColour') ?? '').trim();
		const accentColour = String(form.get('accentColour') ?? '').trim();
		const websiteUsesHeaderColour = form.get('websiteUsesHeaderColour') === 'on';
		const websiteHeaderColour = String(form.get('websiteHeaderColour') ?? headerColour).trim();
		if (!orgName) return fail(400, { error: 'Enter your organisation name.' });
		for (const c of [headerColour, accentColour, websiteHeaderColour]) {
			if (!isHexColour(c)) return fail(400, { error: `"${c}" is not a colour. Use the form #1E4D5C.` });
		}
		const patch: Record<string, unknown> = {
			orgName,
			appName: String(form.get('appName') ?? '').trim().slice(0, 60) || 'Collection Mgr - Lite',
			initials: initials || orgName.slice(0, 2).toUpperCase(),
			headerColour: headerColour.toUpperCase(),
			accentColour: accentColour.toUpperCase(),
			websiteUsesHeaderColour,
			websiteHeaderColour: (websiteUsesHeaderColour ? headerColour : websiteHeaderColour).toUpperCase(),
			footerText: String(form.get('footerText') ?? '').trim()
		};
		try {
			for (const mode of ['light', 'dark'] as const) {
				const file = form.get(`logo_${mode}`);
				if (file instanceof File && file.size > 0) patch[mode === 'light' ? 'logoLight' : 'logoDark'] = await saveLogo(file, mode);
				if (form.get(`remove_${mode}`) === 'on') patch[mode === 'light' ? 'logoLight' : 'logoDark'] = null;
			}
		} catch (err) {
			return fail(400, { error: (err as Error).message });
		}
		await saveSetting('branding', patch, locals.user!.id);
		return { ok: 'Branding saved. The website picks it up next time it is published.' };
	}
};
