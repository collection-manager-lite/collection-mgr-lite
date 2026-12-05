/**
 * Private iCalendar feed of one person's roster entries. The token in the address is the only
 * key, so only its hash is stored (roster-feed.ts).
 */

import { buildIcs } from '#lib/server/ical.ts';
import { feedEvents, userForFeed } from '#lib/server/roster-feed.ts';
import { getSettings } from '#lib/server/settings.ts';
import { error } from '@sveltejs/kit';

/**
 * A person's private calendar feed (iCalendar), for Google, Apple or Outlook calendars, which
 * cannot sign in. The secret link is the only key; resetting it in Profile stops the old one.
 */
export async function GET({ params, url }) {
	const { roster, branding, features } = await getSettings('roster', 'branding', 'features');
	if (!features.staffRoster || !roster.calendarFeeds) error(404, 'Not found');
	const token = params.token.replace(/\.ics$/, '');
	const user = await userForFeed(token);
	if (!user) error(404, 'Not found');
	const ics = buildIcs(`${branding.orgName} roster`, url.hostname, await feedEvents(user.id));
	return new Response(ics, {
		headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, max-age=300', 'X-Robots-Tag': 'noindex' }
	});
}
