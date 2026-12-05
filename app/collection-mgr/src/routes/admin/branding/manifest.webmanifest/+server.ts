/**
 * Web app manifest for installing the staff app, built from Settings, Branding.
 */

import { appIconVersion } from '#lib/server/app-icon.ts';
import { getSetting } from '#lib/server/settings.ts';

/**
 * Web app manifest: lets staff install the app on a phone, tablet or computer so it
 * opens in its own window with its own icon. Built from Settings, Branding.
 * Public, because browsers fetch it without signing in.
 */
export async function GET() {
	const b = await getSetting('branding');
	const v = appIconVersion(b);
	const icon = (name: string, size: number, purpose: 'any' | 'maskable') => ({
		src: `/admin/branding/icon/${name}.png?v=${v}`,
		sizes: `${size}x${size}`,
		type: 'image/png',
		purpose
	});
	const manifest = {
		id: '/admin',
		name: b.appName === b.orgName ? b.appName : `${b.orgName}: ${b.appName}`,
		short_name: b.orgName,
		description: `Collection records for ${b.orgName}.`,
		start_url: '/admin',
		scope: '/admin',
		display: 'standalone',
		orientation: 'any',
		background_color: '#ffffff',
		theme_color: b.headerColour,
		icons: [icon('192', 192, 'any'), icon('512', 512, 'any'), icon('maskable-192', 192, 'maskable'), icon('maskable-512', 512, 'maskable')]
	};
	return new Response(JSON.stringify(manifest, null, 2), {
		headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-cache' }
	});
}
