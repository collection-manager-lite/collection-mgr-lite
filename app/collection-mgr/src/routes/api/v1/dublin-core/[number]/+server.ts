/**
 * Open API: one Public object as a Simple Dublin Core record (JSON-LD, or oai_dc XML with
 * format=xml or an Accept header asking for XML).
 */

import { apiError, apiOptions, apiRoute, dublinCoreObject } from '#lib/server/api.ts';
import { dublinCoreFormat } from '#lib/server/dublin-core.ts';

/** One public object as a Dublin Core record. */
export const GET = (event) =>
	apiRoute(event, async () => {
		const format = dublinCoreFormat(event.url, event.request.headers.get('accept'));
		if (format !== 'json' && format !== 'xml') return apiError(400, format);
		return (await dublinCoreObject(event.params.number, event.url.origin, format)) ?? apiError(404, 'No public object has that number.');
	});
export const OPTIONS = () => apiOptions();
