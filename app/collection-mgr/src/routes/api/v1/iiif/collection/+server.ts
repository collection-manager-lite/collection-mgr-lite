/**
 * Open API: IIIF Presentation 3.0 collection of every Public object with images.
 */

import { apiJson, apiOptions, apiRoute, iiifCollection } from '#lib/server/api.ts';

/** IIIF Presentation 3.0 collection of every public object with images. */
export const GET = (event) =>
	apiRoute(event, async () => {
		const res = apiJson(await iiifCollection(event.url.origin));
		res.headers.set('Content-Type', 'application/ld+json;profile="http://iiif.io/api/presentation/3/context.json"');
		return res;
	});
export const OPTIONS = () => apiOptions();
