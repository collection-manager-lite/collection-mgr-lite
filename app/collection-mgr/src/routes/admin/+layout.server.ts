/**
 * Root layout for /admin: branding (colours, logo, icon version) used by every page, including
 * sign in and setup.
 */

import { brandCssVars } from '#lib/branding.ts';
import { appIconVersion } from '#lib/server/app-icon.ts';
import { getSetting } from '#lib/server/settings.ts';

export async function load() {
	const b = await getSetting('branding');
	return {
		brand: {
			orgName: b.orgName,
			appName: b.appName,
			initials: b.initials,
			hasLogoLight: !!b.logoLight,
			hasLogoDark: !!b.logoDark,
			css: brandCssVars(b.headerColour, b.accentColour),
			headerColour: b.headerColour,
			// Changes when the installed app's name, colour or icon changes.
			iconVersion: appIconVersion(b),
			version: encodeURIComponent(`${b.logoLight ?? ''}${b.logoDark ?? ''}`).slice(-12)
		}
	};
}
