/**
 * Colour helpers for branding: pick readable text colours, derive a dark mode
 * accent and check WCAG AA contrast. Used by the root layout and the live
 * preview in Settings, Branding.
 */

/** True for a six digit hex colour such as #1f6feb, the only form Settings, Branding accepts. */
export function isHexColour(v: string) {
	return /^#[0-9a-fA-F]{6}$/.test(v);
}

function rgb(hex: string): [number, number, number] {
	const n = parseInt(hex.slice(1), 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: [number, number, number]) {
	return '#' + [r, g, b].map((c) => Math.round(Math.max(0, Math.min(255, c))).toString(16).padStart(2, '0')).join('');
}

/** Relative luminance of a hex colour (WCAG 2 formula), from 0 for black to 1 for white. */
export function luminance(hex: string) {
	const [r, g, b] = rgb(hex).map((c) => {
		const s = c / 255;
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colours, from 1 to 21. Text needs 4.5 or more to pass AA. */
export function contrast(a: string, b: string) {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

/** White or near black, whichever reads better on the colour. */
export function readableOn(hex: string) {
	return contrast(hex, '#ffffff') >= contrast(hex, '#0a0a0a') ? '#ffffff' : '#0a0a0a';
}

/** Lighten a brand colour until it reads well on the dark background. */
export function darkVariant(hex: string, bg = '#0a0a0a') {
	let c = rgb(hex);
	for (let i = 0; i < 20 && contrast(toHex(c), bg) < 4.5; i++) {
		c = c.map((v) => v + (255 - v) * 0.12) as [number, number, number];
	}
	return toHex(c);
}

export interface BrandCheck {
	ok: boolean;
	messages: string[];
}

/** Check a header and accent colour pair and list plain language warnings for any that fail WCAG AA. */
export function checkBrand(header: string, accent: string): BrandCheck {
	const messages: string[] = [];
	const headerText = readableOn(header);
	if (contrast(header, headerText) < 4.5) messages.push('Header text may be hard to read on this header colour.');
	if (contrast(accent, readableOn(accent)) < 4.5) messages.push('Button text may be hard to read on this accent colour.');
	if (contrast(accent, '#ffffff') < 3) messages.push('Links in this accent colour may be hard to see on white.');
	return { ok: messages.length === 0, messages };
}

/** CSS custom properties for the brand colours, including readable text colours and the dark mode accent. */
export function brandCssVars(header: string, accent: string) {
	const dark = darkVariant(accent);
	return [
		`--brand-header:${header}`,
		`--brand-header-fg:${readableOn(header)}`,
		`--brand-accent:${accent}`,
		`--brand-accent-fg:${readableOn(accent)}`,
		`--brand-accent-dark:${dark}`,
		`--brand-accent-dark-fg:${readableOn(dark)}`
	].join(';');
}

/** Up to two initials from an organisation name, used when no logo is uploaded. */
export function initialsFrom(name: string) {
	const words = name.trim().split(/\s+/).filter(Boolean);
	return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? 'CM').slice(0, 2)).toUpperCase();
}
