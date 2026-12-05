/**
 * Settings home: opens the first Settings page (Branding).
 */

import { redirect } from '@sveltejs/kit';

export function load() {
	redirect(307, '/admin/settings/branding');
}
