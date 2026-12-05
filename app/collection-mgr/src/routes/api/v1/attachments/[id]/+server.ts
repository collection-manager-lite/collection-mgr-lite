/**
 * Open API: downloads a Public attachment of a Public object.
 */

import { apiError, apiOptions, apiRoute, publicAttachment } from '#lib/server/api.ts';

/** A public document (download). */
export const GET = (event) =>
	apiRoute(event, async (headers) => {
		const id = Number(event.params.id);
		return Number.isInteger(id) ? publicAttachment(id, false, headers) : apiError(404, 'Not found');
	});
export const OPTIONS = () => apiOptions();
