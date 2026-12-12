/**
 * Open API root (ADR 0011): version and links to the other endpoints.
 */

import { API_VERSION, apiJson, apiOptions, apiRoute } from '#lib/server/api.ts';
import { getSetting } from '#lib/server/settings.ts';

/** Index of the open API. */
export const GET = (event) =>
	apiRoute(event, async () => {
		const o = event.url.origin;
		const { orgName } = await getSetting('branding');
		return apiJson({
			name: `${orgName} open collection API`,
			version: API_VERSION,
			description: 'Read only data about Public objects. Never includes valuations, contact details or anything Private or Restricted.',
			links: {
				objects: `${o}/api/v1/objects`,
				collections: `${o}/api/v1/collections`,
				locations: `${o}/api/v1/locations`,
				iiifCollection: `${o}/api/v1/iiif/collection`,
				dublinCore: `${o}/api/v1/dublin-core`,
				openapi: `${o}/api/v1/openapi.json`,
				docs: `${o}/api/v1/docs`
			}
		});
	});
export const OPTIONS = () => apiOptions();
