/**
 * Open API: Public locations with object counts.
 */

import { apiJson, apiOptions, apiRoute, listLocations } from '#lib/server/api.ts';

/** Public display locations only (galleries and displays, never stores). */
export const GET = (event) => apiRoute(event, async () => apiJson(await listLocations()));
export const OPTIONS = () => apiOptions();
