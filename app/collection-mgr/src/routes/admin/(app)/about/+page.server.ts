import { getSetting } from '#lib/server/settings.ts';

export async function load() {
	const { sourceCodeUrl } = await getSetting('licensing');
	// The container sets APP_VERSION at build time.
	return { version: process.env.APP_VERSION || 'development', sourceCodeUrl };
}
