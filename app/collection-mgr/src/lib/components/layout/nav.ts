/**
 * The staff app side menu: which links show, their icons and which role or feature switch each
 * needs. Stage pages are reached from the dashboard cards, not the menu (the Team, 5 December 2026).
 */

import Box from '@lucide/svelte/icons/box';
import House from '@lucide/svelte/icons/house';
import Image from '@lucide/svelte/icons/image';
import Layers from '@lucide/svelte/icons/layers';
import LifeBuoy from '@lucide/svelte/icons/life-buoy';
import MapPin from '@lucide/svelte/icons/map-pin';
import Settings from '@lucide/svelte/icons/settings';
import Users from '@lucide/svelte/icons/users';
import Globe from '@lucide/svelte/icons/globe';
import Handshake from '@lucide/svelte/icons/handshake';
import Contact from '@lucide/svelte/icons/contact';
import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';
import BookOpen from '@lucide/svelte/icons/book-open';
import CalendarDays from '@lucide/svelte/icons/calendar-days';
import MessageSquare from '@lucide/svelte/icons/message-square';
import UserRound from '@lucide/svelte/icons/user-round';

/**
 * Side menu. The stage pages (Object entry, Accessioning, Movement, Exits)
 * are not listed: staff reach them from the dashboard stage cards, so they
 * light up Dashboard.
 */
export const mainNav = [
	{
		href: '/admin',
		label: 'Dashboard',
		icon: House,
		exact: true,
		alsoFor: ['/admin/entry', '/admin/accessioning', '/admin/movement', '/admin/exits']
	},
	{ href: '/admin/objects', label: 'Objects', icon: Box },
	{ href: '/admin/media', label: 'Media', icon: Image },
	{ href: '/admin/stories', label: 'Stories', icon: BookOpen, alsoFor: ['/admin/import/stories'] },
	{ href: '/admin/collections', label: 'Collections', icon: Layers },
	{ href: '/admin/stocktake', label: 'Stocktake', icon: ClipboardCheck },
	{ href: '/admin/loans', label: 'Loans', icon: Handshake },
	{ href: '/admin/contacts', label: 'Contacts', icon: Contact },
	{ href: '/admin/website', label: 'Website', icon: Globe },
	{ href: '/admin/roster', label: 'Roster', icon: CalendarDays },
	{ href: '/admin/messages', label: 'Messages', icon: MessageSquare, badge: 'messages' as const },
	{ href: '/admin/help', label: 'Help', icon: LifeBuoy }
];

/** Whether a menu item shows: Roster and Messages only while switched on in Settings. */
export const navItemOn = (href: string, rosterOn: boolean, messagesOn: boolean) =>
	href === '/admin/roster' ? rosterOn : href === '/admin/messages' ? messagesOn : true;

/** The Staff role sees only these (and its own profile from the avatar menu). */
export const staffNav = [
	{ href: '/admin/roster', label: 'Roster', icon: CalendarDays },
	{ href: '/admin/messages', label: 'Messages', icon: MessageSquare, badge: 'messages' as const },
	{ href: '/admin/help', label: 'Help', icon: LifeBuoy }
];

/** Staff on a phone get a bar along the bottom instead of the menu (from Rosty). */
export const staffBottomNav = [
	{ href: '/admin/roster', label: 'Roster', icon: CalendarDays },
	{ href: '/admin/messages', label: 'Messages', icon: MessageSquare, badge: 'messages' as const },
	{ href: '/admin/profile', label: 'Profile', icon: UserRound }
];

export const adminNav = [
	{ href: '/admin/locations', label: 'Locations', icon: MapPin },
	{ href: '/admin/settings/users', label: 'Users', icon: Users },
	{ href: '/admin/settings', label: 'Settings', icon: Settings, notPrefix: '/admin/settings/users' }
];
