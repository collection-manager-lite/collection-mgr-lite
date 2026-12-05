/**
 * About page: app version and licence (AGPL-3.0-only) and the Spectrum acknowledgement.
 */

import { getSetting } from '#lib/server/settings.ts';

export async function load() {
	const { sourceCodeUrl } = await getSetting('licensing');
	// The container sets APP_VERSION at build time.
	return { version: process.env.APP_VERSION || 'development', sourceCodeUrl };
}
