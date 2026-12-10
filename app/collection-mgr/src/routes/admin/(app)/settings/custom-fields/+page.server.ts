/**
 * The old Settings, Custom fields address. Custom fields became User fields (the Team,
 * 10 December 2026), so bookmarks and help links go to the new page.
 */

import { redirect } from '@sveltejs/kit';

export function load() {
	redirect(308, '/admin/settings/user-fields');
}
