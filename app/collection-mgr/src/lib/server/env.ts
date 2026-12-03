// Read at run time from the process environment (Docker or .env in development).
const env = process.env;

function required(name: string): string {
	const v = env[name];
	if (!v) throw new Error(`${name} is not set. See docs/install.md.`);
	return v;
}

/** Server configuration from environment variables (secrets and URLs only). */
export const config = {
	get databaseUrl() {
		return required('DATABASE_URL');
	},
	get authSecret() {
		return required('BETTER_AUTH_SECRET');
	},
	get encryptionKey() {
		return required('SETTINGS_ENCRYPTION_KEY');
	},
	get internalToken() {
		return env.INTERNAL_TOKEN ?? '';
	},
	/** Public address, for example https://collection.example.org. Optional. */
	get origin() {
		return env.ORIGIN || undefined;
	},
	/** Code shown in the container log that the setup wizard asks for. */
	get setupCode() {
		return env.SETUP_CODE || '';
	},
	/** Development only: print emails to the console when SMTP is not set up. */
	get emailDevLog() {
		return env.EMAIL_DEV_LOG === '1';
	},
	get mediaDir() {
		return env.MEDIA_DIR || '/data/media';
	},
	/** Built public websites (builds/, current, previous and live links). */
	get siteDir() {
		return env.SITE_DIR || '/data/site';
	},
	/** Optional template overrides copied over the shipped Astro templates. */
	get siteTemplatesDir() {
		return env.SITE_TEMPLATES_DIR || '/data/site-templates';
	},
	/** The Astro website project shipped with the app. */
	get websiteDir() {
		return env.WEBSITE_DIR || '';
	}
};
