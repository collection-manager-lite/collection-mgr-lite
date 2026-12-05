/**
 * Open API: the OpenAPI 3.1 description of this API.
 */

import { apiJson, apiOptions, apiRoute } from '#lib/server/api.ts';
import { openApiDocument } from '#lib/server/openapi.ts';
import { getSetting } from '#lib/server/settings.ts';

/** OpenAPI description, hidden while the API is off. */
export const GET = (event) => apiRoute(event, async () => apiJson(openApiDocument(event.url.origin, (await getSetting('branding')).orgName)));
export const OPTIONS = () => apiOptions();
