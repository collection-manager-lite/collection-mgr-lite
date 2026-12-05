/**
 * Open API: a Public image in one size.
 */

import { apiError, apiOptions, apiRoute, publicImage } from '#lib/server/api.ts';

/** A public image: thumb, medium, large, or original when the collection allows it. */
export const GET = (event) =>
	apiRoute(event, async (headers) => {
		const id = Number(event.params.id);
		if (!Number.isInteger(id) || !['thumb', 'medium', 'large', 'original'].includes(event.params.size)) return apiError(404, 'Not found');
		return publicImage(id, event.params.size, headers);
	});
export const OPTIONS = () => apiOptions();
