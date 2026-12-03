import { redirect } from '@sveltejs/kit';

// The public website (Phase 2) is a static site served by Caddy. Until it is
// published and switched on, the site address goes to the staff sign in page.
export function load() {
	redirect(307, '/admin');
}
