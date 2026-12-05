/**
 * What the Staff role may open (pure, unit tested). Staff see only the roster, roster messages,
 * their own profile, help and the About and licence page; every other staff page and endpoint is
 * refused. Deny by default: a new page is closed to Staff unless it is listed here.
 */
const STAFF_PREFIXES = ['/admin/roster', '/admin/messages', '/admin/profile', '/admin/help', '/admin/help-images', '/admin/about', '/admin/signout', '/admin/avatar/'];

export function staffMayOpen(path: string): boolean {
	return STAFF_PREFIXES.some((p) => path === p || path.startsWith(p.endsWith('/') ? p : p + '/'));
}

/** Where Staff land when they open the staff app's home page. */
export const STAFF_HOME = '/admin/roster';

/** Where Staff land while the roster is switched off in Settings, Roster. */
export const STAFF_HOME_ROSTER_OFF = '/admin/profile';

const ROSTER_PREFIXES = ['/admin/roster', '/admin/messages', '/api/roster-feed'];

/** Pages and endpoints that belong to the staff roster, closed while the roster is switched off. */
export function isRosterPath(path: string): boolean {
	return ROSTER_PREFIXES.some((p) => path === p || path.startsWith(p + '/'));
}
