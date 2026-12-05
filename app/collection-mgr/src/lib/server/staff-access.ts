/**
 * What the Staff role may open (pure, unit tested). Staff see only the roster, roster messages,
 * their own profile, help and the About and licence page; every other staff page and endpoint is
 * refused. Deny by default: a new page is closed to Staff unless it is listed here.
 */

const STAFF_PREFIXES = ['/admin/roster', '/admin/messages', '/admin/profile', '/admin/help', '/admin/help-images', '/admin/about', '/admin/signout', '/admin/avatar/'];

/** True when the Staff role may open this path. */
export function staffMayOpen(path: string): boolean {
	return STAFF_PREFIXES.some((p) => path === p || path.startsWith(p.endsWith('/') ? p : p + '/'));
}

/** Where Staff land when they open the staff app's home page. */
export const STAFF_HOME = '/admin/roster';

const under = (path: string, prefixes: string[]) => prefixes.some((p) => path === p || path.startsWith(p + '/'));

/** Pages and endpoints that belong to the staff roster, closed while the roster is switched off. */
export function isRosterPath(path: string): boolean {
	return under(path, ['/admin/roster', '/api/roster-feed']);
}

/** Pages that belong to in-app messages, closed while messages are switched off. */
export function isMessagesPath(path: string): boolean {
	return under(path, ['/admin/messages']);
}

/**
 * Where Staff land: the roster, else messages, else their profile. Staff can always sign in,
 * even with both switched off, because Staff features will grow later (the Team).
 */
export function staffHome(rosterOn: boolean, messagesOn: boolean): string {
	return rosterOn ? STAFF_HOME : messagesOn ? '/admin/messages' : '/admin/profile';
}
