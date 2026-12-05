/**
 * Icons for installing the staff app (web app manifest and Apple touch icon), drawn with sharp
 * from Settings, Branding and cached in memory until the branding changes. See ICON_VARIANTS
 * for the sizes.
 */

import { createHash } from 'node:crypto';
import sharp from 'sharp';
import type { BrandingSettings } from '@cml/db/settings';
import { readableOn } from '#lib/branding.ts';
import { readLogo } from './branding-files.ts';

/**
 * Icons for installing the staff app on a phone or computer (the web app manifest
 * and the Apple touch icon). They are made from Settings, Branding: the light mode
 * logo on white when one is uploaded, otherwise the app's box symbol on the header
 * colour. Made on first request and kept in memory until the branding changes.
 */
export const ICON_VARIANTS = {
	'192': { size: 192, fullBleed: false },
	'512': { size: 512, fullBleed: false },
	// Maskable icons fill the whole square; phones cut them to a circle or rounded shape.
	'maskable-192': { size: 192, fullBleed: true },
	'maskable-512': { size: 512, fullBleed: true },
	// iOS shows transparent corners as black, so this one fills the square too.
	'apple-touch': { size: 180, fullBleed: true }
} as const;
export type IconVariant = keyof typeof ICON_VARIANTS;

/** True for one of the icon sizes the manifest lists. */
export function isIconVariant(v: string): v is IconVariant {
	return Object.hasOwn(ICON_VARIANTS, v);
}

/** Changes whenever anything the manifest or icons use changes, so browsers fetch them again. */
export function appIconVersion(b: BrandingSettings) {
	return createHash('sha256').update([b.orgName, b.appName, b.headerColour, b.logoLight ?? ''].join('\n')).digest('hex').slice(0, 10);
}

/** The box symbol from favicon.svg, drawn on the header colour. */
function symbolSvg(size: number, colour: string, rounded: boolean) {
	const ink = readableOn(colour);
	const rx = rounded ? 7 : 0;
	return Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">` +
			`<rect width="32" height="32" rx="${rx}" fill="${colour}"/>` +
			`<path d="M9 11h14v12H9z" fill="none" stroke="${ink}" stroke-width="2"/>` +
			`<path d="M12 8h8" stroke="${ink}" stroke-width="2"/></svg>`
	);
}

async function logoIcon(bytes: Buffer, size: number, fullBleed: boolean) {
	// Full bleed icons keep the logo inside the safe area phones never cut off.
	const inner = Math.round(size * (fullBleed ? 0.6 : 0.8));
	const logo = await sharp(bytes, { density: 300 })
		.resize(inner, inner, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
		.png()
		.toBuffer();
	const radius = fullBleed ? 0 : Math.round(size * 0.22);
	const tile = Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="#ffffff"/></svg>`
	);
	return sharp(tile).composite([{ input: logo, gravity: 'centre' }]).png().toBuffer();
}

const made = new Map<string, Buffer>();

/** The PNG for one icon size, made on first request and then served from memory. */
export async function appIcon(b: BrandingSettings, variant: IconVariant): Promise<Buffer> {
	const key = `${variant}:${appIconVersion(b)}`;
	const hit = made.get(key);
	if (hit) return hit;
	const { size, fullBleed } = ICON_VARIANTS[variant];
	let png: Buffer | null = null;
	if (b.logoLight) {
		try {
			png = await logoIcon((await readLogo(b.logoLight)).bytes, size, fullBleed);
		} catch {
			// A missing or unreadable logo falls back to the symbol below.
		}
	}
	png ??= await sharp(symbolSvg(size, b.headerColour, !fullBleed)).png().toBuffer();
	// Drop icons made for older branding.
	for (const k of made.keys()) if (k.startsWith(`${variant}:`)) made.delete(k);
	made.set(key, png);
	return png;
}
