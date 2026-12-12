/**
 * Open API: a page of Public objects as Simple Dublin Core (JSON-LD, or oai_dc XML with
 * format=xml or an Accept header asking for XML). Searched and paged like /api/v1/objects.
 */

import { apiError, apiOptions, apiRoute, dublinCoreList, parseObjectQuery } from '#lib/server/api.ts';
import { dublinCoreFormat } from '#lib/server/dublin-core.ts';

/** Public objects as Dublin Core records, paged, searchable and filterable. */
export const GET = (event) =>
	apiRoute(event, async () => {
		const format = dublinCoreFormat(event.url, event.request.headers.get('accept'));
		if (format !== 'json' && format !== 'xml') return apiError(400, format);
		const q = parseObjectQuery(event.url);
		if (typeof q === 'string') return apiError(400, q);
		return dublinCoreList(q, event.url.origin, format);
	});
export const OPTIONS = () => apiOptions();
