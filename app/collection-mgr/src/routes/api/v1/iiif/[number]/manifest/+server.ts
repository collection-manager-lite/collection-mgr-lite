/**
 * Open API: IIIF Presentation 3.0 manifest for one Public object.
 */

import { apiError, apiJson, apiOptions, apiRoute, iiifManifest } from '#lib/server/api.ts';

/** IIIF Presentation 3.0 manifest for one public object. */
export const GET = (event) =>
	apiRoute(event, async () => {
		const m = await iiifManifest(event.params.number, event.url.origin);
		if (!m) return apiError(404, 'No public object has that number.');
		const res = apiJson(m);
		res.headers.set('Content-Type', 'application/ld+json;profile="http://iiif.io/api/presentation/3/context.json"');
		return res;
	});
export const OPTIONS = () => apiOptions();
