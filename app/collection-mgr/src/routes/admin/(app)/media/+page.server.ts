import { allRights } from '#lib/server/catalogue.ts';
import { listMedia, mediaAttentionCounts } from '#lib/server/media.ts';
import { countObjects } from '#lib/server/objects.ts';
import { getSetting } from '#lib/server/settings.ts';

export async function load({ url }) {
	const sp = url.searchParams;
	const kind = sp.get('kind');
	const att = sp.get('attention');
	const rights = sp.get('rights');
	const [list, counts, features, rightsList, publicNoImage, publicObjects] = await Promise.all([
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
		countObjects({ statuses: ['accessioned'], visibility: 'public' })
	]);
	return { list, counts: { ...counts, publicNoImage, publicObjects }, features, rights: rightsList, attention: att, kind, rightsFilter: rights ?? '' };
}
