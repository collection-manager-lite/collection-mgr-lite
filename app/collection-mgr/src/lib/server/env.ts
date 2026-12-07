/**
 * Server configuration from environment variables. Only secrets, addresses and folder paths
 * come from the environment; every other default lives in Settings (ADR 0010). Getters read
 * the environment when used, so building the app needs none of them.
 */

// Read at run time from the process environment (Docker or .env in development).
const env = process.env;

function required(name: string): string {
	const v = env[name];
	if (!v) throw new Error(`${name} is not set. See docs/install.md.`);
	return v;
}

/** Server configuration from environment variables (secrets and URLs only). */
export const config = {
	/** PostgreSQL address. Required. */
	get databaseUrl() {
		return required('DATABASE_URL');
	},
	/** Secret that signs sign in sessions. Required. */
	get authSecret() {
		return required('BETTER_AUTH_SECRET');
	},
	/** Key that encrypts secrets kept in settings. Required. */
	get encryptionKey() {
		return required('SETTINGS_ENCRYPTION_KEY');
	},
	/** Token the container's recovery command uses to ask the app for a sign in code. */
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
	/** Where media files live (the /data/media volume). */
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
	},
	/** Database backups, restore requests and uploaded backup files. */
	get backupDir() {
		return env.BACKUP_DIR || '/data/backups';
	},
	/** Connection used by pg_dump. The container sets one that can read every table. */
	get backupDatabaseUrl() {
		return env.BACKUP_DATABASE_URL || required('DATABASE_URL');
	},
	/** Set by the container: a restore requested in the app runs when the app restarts. */
	get restoreEnabled() {
		return env.CML_RESTORE === '1';
	},
	/** Public demo server: one button sign in, no email sent, some settings locked (see demo.ts). */
	get demoMode() {
		return env.DEMO_MODE === '1';
	},
	/** The account the demo sign in button uses. It must be an active user. */
	get demoUserEmail() {
		return (env.DEMO_USER_EMAIL ?? '').trim().toLowerCase();
	},
	/** The app version shown in Settings, About (set from the release tag). */
	get appVersion() {
		return env.APP_VERSION || 'development';
	}
};
