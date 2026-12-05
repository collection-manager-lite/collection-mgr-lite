/**
 * JSON for an inline <script type="application/ld+json"> block.
 *
 * JSON.stringify leaves "<" as it is, so a title holding "</script>" would end
 * the block early and let the rest of the text run as script. Writing <, >, &
 * and the two JavaScript line separators as \u escapes keeps the JSON the same
 * for search engines while making it impossible to leave the block (security
 * review H1, the Team, 5 December 2026).
 */

/** JSON that is safe to place inside an inline script block (see the module header). */
export function jsonForScript(value: unknown): string {
	return JSON.stringify(value)
		.replace(/</g, '\\u003c')
		.replace(/>/g, '\\u003e')
		.replace(/&/g, '\\u0026')
		.replace(/\u2028/g, '\\u2028')
		.replace(/\u2029/g, '\\u2029');
}
