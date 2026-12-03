import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
import Box from '@lucide/svelte/icons/box';
import House from '@lucide/svelte/icons/house';
import Image from '@lucide/svelte/icons/image';
import Inbox from '@lucide/svelte/icons/inbox';
import Layers from '@lucide/svelte/icons/layers';
import LifeBuoy from '@lucide/svelte/icons/life-buoy';
import MapPin from '@lucide/svelte/icons/map-pin';
import Settings from '@lucide/svelte/icons/settings';
import Stamp from '@lucide/svelte/icons/stamp';
import Users from '@lucide/svelte/icons/users';
import Globe from '@lucide/svelte/icons/globe';
import DoorOpen from '@lucide/svelte/icons/door-open';
import Handshake from '@lucide/svelte/icons/handshake';
import Contact from '@lucide/svelte/icons/contact';
import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';

/**
 * Side menu. Items are added as each phase builds them.
 */
export const mainNav = [
	{ href: '/admin', label: 'Dashboard', icon: House, exact: true },
	{ href: '/admin/objects', label: 'Objects', icon: Box },
	{ href: '/admin/entry', label: 'Object entry', icon: Inbox },
	{ href: '/admin/accessioning', label: 'Accessioning', icon: Stamp },
	{ href: '/admin/collections', label: 'Collections', icon: Layers },
	{ href: '/admin/movement', label: 'Movement', icon: ArrowLeftRight },
	{ href: '/admin/stocktake', label: 'Stocktake', icon: ClipboardCheck },
	{ href: '/admin/exits', label: 'Exits', icon: DoorOpen },
	{ href: '/admin/loans', label: 'Loans', icon: Handshake },
	{ href: '/admin/contacts', label: 'Contacts', icon: Contact },
	{ href: '/admin/media', label: 'Media', icon: Image },
	{ href: '/admin/website', label: 'Website', icon: Globe },
	{ href: '/admin/help', label: 'Help', icon: LifeBuoy }
];

export const adminNav = [
	{ href: '/admin/locations', label: 'Locations', icon: MapPin },
	{ href: '/admin/settings/users', label: 'Users', icon: Users },
	{ href: '/admin/settings', label: 'Settings', icon: Settings, notPrefix: '/admin/settings/users' }
];
