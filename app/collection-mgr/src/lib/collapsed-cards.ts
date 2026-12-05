/**
 * Which detail cards a person has collapsed, remembered per person in this
 * browser. Kept in a cookie (not localStorage) so the server can draw a
 * collapsed card collapsed straight away, without a flash of the open card.
 * Cards are open unless their id is in the list.
 */

const ONE_YEAR = 60 * 60 * 24 * 400;
const MAX_IDS = 100;

/** Cookie that remembers which cards a person folded (one cookie per user in each browser). */
export const cardCookieName = (userId: string) => `cml-cards-${userId}`;

/** Read the folded card ids from the cookie value, ignoring empty or unexpected entries. */
export function parseCollapsed(raw: string | undefined | null): string[] {
	if (!raw) return [];
	return raw
		.split(',')
		.map((s) => s.trim())
		.filter((s) => /^[a-z0-9._-]{1,60}$/i.test(s))
		.slice(0, MAX_IDS);
}

/** Changes made in this tab, so later pages see them before the server does. */
const changed = new Map<string, boolean>();

/** Whether a card starts open, given the list the server read from the cookie. */
export function cardStartsOpen(id: string, fromServer: string[] | undefined): boolean {
	const local = changed.get(id);
	if (local !== undefined) return local;
	return !(fromServer ?? []).includes(id);
}

/** Remember a card's state for this person in this browser. */
export function rememberCard(userId: string, id: string, open: boolean, fromServer: string[] | undefined) {
	changed.set(id, open);
	const collapsed = new Set(fromServer ?? []);
	for (const [k, v] of changed) {
		if (v) collapsed.delete(k);
		else collapsed.add(k);
	}
	const value = [...collapsed].slice(0, MAX_IDS).join(',');
	try {
		document.cookie = value
			? `${cardCookieName(userId)}=${value}; Path=/admin; Max-Age=${ONE_YEAR}; SameSite=Lax`
			: `${cardCookieName(userId)}=; Path=/admin; Max-Age=0; SameSite=Lax`;
	} catch {
		// Cookies blocked: the card still opens and closes, it just forgets.
	}
}
