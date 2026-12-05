/** Where the browser loads a person's profile picture. The file name's hash keeps caches fresh after a change. */

/**
 * The address of a person's profile picture, or null when they have none. The `v` parameter changes with the picture so browsers fetch the new one.
 */
export function avatarUrl(u: { id: string; image?: string | null }): string | null {
	if (!u.image) return null;
	const v = u.image.match(/-([0-9a-f]+)\.\w+$/)?.[1] ?? '';
	return `/admin/avatar/${encodeURIComponent(u.id)}${v ? `?v=${v}` : ''}`;
}

/** Two letter initials shown when a person has no picture. */
export function initialsOf(u: { firstName: string; lastName: string }): string {
	return `${u.firstName[0] ?? ''}${u.lastName[0] ?? ''}`.toUpperCase();
}

/** Longest job role and bio a profile keeps. */
export const JOB_ROLE_MAX = 80;
export const BIO_MAX = 1000;

/**
 * True only for a picture this app made for this person: avatars/<their id>-<hash>.webp.
 * The user row's image is never trusted on its own, so a bad value can never read or
 * delete another file on the media volume (security review H2, the Team, 5 December 2026).
 */
export function isOwnAvatarPath(userId: string, rel: string | null | undefined): rel is string {
	if (!rel) return false;
	const safeId = userId.replace(/[^A-Za-z0-9_-]/g, '');
	return new RegExp(`^avatars/${safeId}-[0-9a-f]{12}\\.webp$`).test(rel);
}
