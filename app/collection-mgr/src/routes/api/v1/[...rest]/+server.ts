/**
 * Open API catch all: unknown addresses answer a JSON 404 (or the switched off answer).
 */

import { apiError, apiGate } from '#lib/server/api.ts';

/** Anything else under /api/v1. */
export const fallback = async (event) => {
	const gate = await apiGate(event);
	return 'response' in gate ? gate.response : apiError(404, 'Not found. See /api/v1 for the list of addresses.');
};
