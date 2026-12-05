/**
 * Open API: one Public object by object number.
 */

import { apiError, apiJson, apiOptions, apiRoute, getObject } from '#lib/server/api.ts';

/** One public object with its images, stories and documents. */
export const GET = (event) =>
	apiRoute(event, async () => {
		const obj = await getObject(event.params.number, event.url.origin);
		return obj ? apiJson(obj) : apiError(404, 'No public object has that number.');
	});
export const OPTIONS = () => apiOptions();
