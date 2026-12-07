/**
 * Layout for every signed in staff page: the signed in user, feature switches for the menu,
 * unread message count, whether this is a demo server, and the folded card ids (from the cookie, so cards draw folded at once).
 */

import { redirect } from '@sveltejs/kit';
import { getSettings } from '#lib/server/settings.ts';
import type { DatePickerSettings } from '#lib/components/date-picker.svelte';

import { cardCookieName, parseCollapsed } from '#lib/collapsed-cards.ts';
import { unreadCount } from '#lib/server/messages.ts';
import { demoEnabled } from '#lib/server/demo.ts';

export async function load({ locals, cookies }) {
	if (!locals.user) redirect(303, '/admin/signin');
	const { regional, records, features } = await getSettings('regional', 'records', 'features');
	// Every date picker takes these from the Regional defaults.
	const dates: DatePickerSettings = {
		format: regional.dateFormat,
		weekStartsOn: regional.weekStart ?? 1,
		timeZone: regional.timeZone,
		locale: 'en-AU'
	};
	// Tables start with this many rows until a person picks their own.
	// Cards a person has folded away (object record and similar). Read on the
	// server so a folded card is already folded when the page first draws.
	const collapsedCards = parseCollapsed(cookies.get(cardCookieName(locals.user.id)));
	// Unread roster messages, for the badge on Messages in the side menu.
	// The roster is optional (Settings, Roster); while it is off its menu items are hidden.
	const rosterOn = features.staffRoster;
	const messagesOn = features.messages;
	const unreadMessages = messagesOn ? await unreadCount(locals.user).catch(() => 0) : 0;
	return { user: locals.user, dates, tablePageSize: records.pageSize, collapsedCards, unreadMessages, rosterOn, messagesOn, demo: demoEnabled() };
}
