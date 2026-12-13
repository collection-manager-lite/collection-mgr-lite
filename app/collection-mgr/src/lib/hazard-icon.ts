/**
 * The hazard icon: the generic warning sign (yellow triangle, black border, black exclamation
 * mark) shown on hazardous objects' labels, records and lists (the Team, 13 December 2026).
 *
 * Drawn here as an original SVG, so it needs no image file and prints sharply at any size.
 * It is a string, not a component, so the label print page can stamp it into thousands of
 * labels as raw HTML the same way it does barcodes; `hazard-icon.svelte` wraps it for pages.
 * Colours are fixed (not themed) because the sign must look the same on screen and on paper.
 */

/** Safety yellow, close to the yellow used on warning signs. */
export const HAZARD_YELLOW = '#FFCC00';

/** Width to height ratio of the icon (its viewBox is 100 by 88). */
export const HAZARD_ICON_RATIO = 100 / 88;

/**
 * SVG markup for the hazard icon. It fills its box (width and height 100%), so size it with
 * the element around it. `label` becomes the accessible name; leave it empty when text next to
 * the icon already says the object is hazardous.
 */
export function hazardIconSvg(label = 'Hazardous object'): string {
	const a11y = label ? `role="img" aria-label="${escapeAttr(label)}"` : 'aria-hidden="true"';
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 88" width="100%" height="100%" ${a11y} focusable="false" style="display:block">` +
		`<path d="M50 6 L95 82 L5 82 Z" fill="${HAZARD_YELLOW}" stroke="#000" stroke-width="7" stroke-linejoin="round"/>` +
		// Exclamation mark: a bar that narrows towards the bottom, then a dot.
		`<path d="M44.2 34.5 A5.8 5.8 0 0 1 55.8 34.5 L53.2 60.5 A3.2 3.2 0 0 1 46.8 60.5 Z" fill="#000"/>` +
		`<circle cx="50" cy="70.5" r="5" fill="#000"/>` +
		`</svg>`
	);
}

function escapeAttr(s: string) {
	return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
