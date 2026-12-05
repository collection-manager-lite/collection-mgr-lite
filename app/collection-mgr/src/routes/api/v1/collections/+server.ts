/**
 * Open API: Public collection groups with object counts.
 */

import { apiJson, apiOptions, apiRoute, listCollections } from '#lib/server/api.ts';

/** Public collection groups. */
export const GET = (event) => apiRoute(event, async () => apiJson(await listCollections(event.url.origin)));
export const OPTIONS = () => apiOptions();
