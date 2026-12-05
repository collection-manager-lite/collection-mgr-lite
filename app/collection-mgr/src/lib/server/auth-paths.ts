/**
 * Which of the sign in library's own web addresses (/api/auth/*) answer at all.
 *
 * The staff app signs people in, reads sessions and signs out by calling Better Auth on the
 * server (form actions and the request hook), never from the browser, so none of its web
 * endpoints are needed. They stay closed: deny by default, like the Staff guard. Before this,
 * /api/auth/update-user let anyone signed in rewrite their own picture path and name
 * (security review H2, the Team, 5 December 2026). Add a path here only when a browser
 * feature really needs it, and add a test for it.
 */

const ALLOWED: readonly string[] = [];

/** Any address under /api/auth, whatever its letter case or encoding (no other route starts this way). */
export function isAuthPath(path: string): boolean {
	return path.toLowerCase().startsWith('/api/auth');
}

/** True when one of the sign in library's own web addresses may answer (none do today). */
export function authHttpAllowed(path: string): boolean {
	return ALLOWED.includes(path);
}
