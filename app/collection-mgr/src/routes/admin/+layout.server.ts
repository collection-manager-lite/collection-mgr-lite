import { brandCssVars } from '#lib/branding.ts';
import { getSetting } from '#lib/server/settings.ts';

export async function load() {
	const b = await getSetting('branding');
	return {
		brand: {
			orgName: b.orgName,
			initials: b.initials,
			hasLogoLight: !!b.logoLight,
			hasLogoDark: !!b.logoDark,
			css: brandCssVars(b.headerColour, b.accentColour),
			version: encodeURIComponent(`${b.logoLight ?? ''}${b.logoDark ?? ''}`).slice(-12)
		}
	};
}
