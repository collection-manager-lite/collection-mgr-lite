/**
 * Stocktake scan page (ADR 0012). It runs in the browser only: it reads its list from the phone's
 * storage and the server, so the same page opens offline (kept by the service worker).
 */

export const ssr = false;
