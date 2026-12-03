import { error } from '@sveltejs/kit';

export function load({ locals }) {
	if (locals.user?.role !== 'admin') error(403, 'Only Admins can change settings.');
	return {};
}
