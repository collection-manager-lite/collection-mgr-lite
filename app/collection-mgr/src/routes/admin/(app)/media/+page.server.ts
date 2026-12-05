/**
 * Media and publishing stage page: media across all objects with filters, attention counts
 * (missing alt text, rights and so on) and unpublished website changes.
 */

import { allRights } from '#lib/server/catalogue.ts';
import { listMedia, mediaAttentionCounts } from '#lib/server/media.ts';
import { countObjects } from '#lib/server/objects.ts';
import { getSetting } from '#lib/server/settings.ts';
import { changesSincePublish } from '#lib/server/site.ts';

export async function load({ url }) {
	const sp = url.searchParams;
	const kind = sp.get('kind');
	const att = sp.get('attention');
	const rights = sp.get('rights');
	const [list, counts, features, rightsList, publicNoImage, publicObjects, changes, siteState] = await Promise.all([
		listMedia({
			q: sp.get('q') ?? '',
			kind: kind === 'image' || kind === 'audio' || kind === 'video' ? kind : null,
			rights: rights === 'none' ? 'none' : Number(rights) || null,
			attention: att === 'no-rights' || att === 'no-alt' || att === 'failed' ? att : null,
			page: Number(sp.get('page') ?? 1) || 1
		}),
		mediaAttentionCounts(),
		getSetting('features'),
		allRights(false),
		countObjects({ statuses: ['accessioned'], visibility: 'public', attention: 'no-image' }),
		countObjects({ statuses: ['accessioned'], visibility: 'public' }),
		changesSincePublish(),
		getSetting('site')
	]);
	return { list, counts: { ...counts, publicNoImage, publicObjects }, site: { changes, published: !!siteState.currentBuildId }, features, rights: rightsList, attention: att, kind, rightsFilter: rights ?? '' };
}
