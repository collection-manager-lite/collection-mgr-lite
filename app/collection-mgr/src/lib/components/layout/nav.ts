import House from '@lucide/svelte/icons/house';
import LifeBuoy from '@lucide/svelte/icons/life-buoy';
import MapPin from '@lucide/svelte/icons/map-pin';
import Settings from '@lucide/svelte/icons/settings';
import Users from '@lucide/svelte/icons/users';

/**
 * Side menu. Items are added as each phase builds them (Objects, Object entry,
 * Accessioning, Collections, Media, Exits and Import CSV arrive in Phase 1 and 2).
 */
export const mainNav = [
	{ href: '/admin', label: 'Dashboard', icon: House, exact: true },
	{ href: '/admin/locations', label: 'Locations', icon: MapPin },
	{ href: '/admin/help', label: 'Help', icon: LifeBuoy }
];

export const adminNav = [
	{ href: '/admin/settings/users', label: 'Users', icon: Users },
	{ href: '/admin/settings', label: 'Settings', icon: Settings, notPrefix: '/admin/settings/users' }
];

