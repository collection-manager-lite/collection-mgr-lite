/**
 * Open API: the first page preview of a Public attachment.
 */

import { apiError, apiOptions, apiRoute, publicAttachment } from '#lib/server/api.ts';

/** First page preview of a public PDF document. */
export const GET = (event) =>
	apiRoute(event, async (headers) => {
		const id = Number(event.params.id);
		return Number.isInteger(id) ? publicAttachment(id, true, headers) : apiError(404, 'Not found');
	});
export const OPTIONS = () => apiOptions();
