/**
 * Site root inside the app. Caddy serves the published website at `/`; when it is not published
 * or switched on, requests fall through to here and go to the staff app.
 */

import { redirect } from '@sveltejs/kit';

export function load() {
	redirect(307, '/admin');
}
