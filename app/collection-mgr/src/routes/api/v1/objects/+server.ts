/**
 * Open API: search and page through Public objects.
 */

import { apiError, apiJson, apiOptions, apiRoute, listObjects, parseObjectQuery } from '#lib/server/api.ts';

/** Public objects, paged, searchable and filterable. */
export const GET = (event) =>
	apiRoute(event, async () => {
		const q = parseObjectQuery(event.url);
		if (typeof q === 'string') return apiError(400, q);
		return apiJson(await listObjects(q, event.url.origin));
	});
export const OPTIONS = () => apiOptions();
