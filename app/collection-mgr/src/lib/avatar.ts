/** Where the browser loads a person's profile picture. The file name's hash keeps caches fresh after a change. */
export function avatarUrl(u: { id: string; image?: string | null }): string | null {
	if (!u.image) return null;
	const v = u.image.match(/-([0-9a-f]+)\.\w+$/)?.[1] ?? '';
	return `/admin/avatar/${encodeURIComponent(u.id)}${v ? `?v=${v}` : ''}`;
}

export function initialsOf(u: { firstName: string; lastName: string }): string {
	return `${u.firstName[0] ?? ''}${u.lastName[0] ?? ''}`.toUpperCase();
}

/** Longest job role and bio a profile keeps. */
export const JOB_ROLE_MAX = 80;
export const BIO_MAX = 1000;
