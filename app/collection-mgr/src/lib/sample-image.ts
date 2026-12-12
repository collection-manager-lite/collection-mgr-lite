/**
 * Original sample pictures for the demo and test data (pure, unit tested).
 *
 * Purpose: the sample objects (hitchhiker and Sci-Fi) are invented, so there are no real photos of
 * them. `cml-seed-images` (scripts/seed-images.ts) attaches an openly licensed photo where one fits
 * and otherwise draws one of these: a card in the colours of the object's theme, a simple outline
 * of what kind of thing it is, and its title. Nothing is copied from any film, series or product.
 *
 * Logic: `sampleKind` turns the sample data's kind tag or object type into one of the pictograms
 * below; `sampleImageSvg` lays out an SVG that sharp turns into a JPEG. Colours come from a hash
 * of the theme name, so each franchise keeps the same colours from run to run.
 * The text uses the DejaVu Sans font installed in the container (Dockerfile).
 */

/** The outlines a sample picture can show. */
export type SampleKind =
	| 'poster' | 'figure' | 'costume' | 'photo' | 'document' | 'vehicle' | 'cards' | 'badge'
	| 'lunchbox' | 'record' | 'game' | 'mug' | 'ticket' | 'food' | 'artwork' | 'prop' | 'object';

/** The kind tags used by the Sci-Fi sample data (third tag of each object), and object types. */
const KIND_OF: Record<string, SampleKind> = {
	poster: 'poster', lobby: 'poster', figure: 'figure', costume: 'costume', shirt: 'costume', crew: 'costume',
	photo: 'photo', autograph: 'photo', comic: 'document', fanzine: 'document', programme: 'document', book: 'document',
	script: 'document', blueprint: 'document', 'vehicle toy': 'vehicle', 'studio model': 'vehicle', cards: 'cards',
	badge: 'badge', lunchbox: 'lunchbox', record: 'record', game: 'game', mug: 'mug', ticket: 'ticket', food: 'food',
	concept: 'artwork', prop: 'prop',
	// Object types (hitchhiker sample data and anything else).
	document: 'document', 'toy or game': 'game', 'clothing and textile': 'costume', ceramic: 'mug', artwork: 'artwork',
	'prop or replica': 'prop', model: 'vehicle', 'sound or video recording': 'record', photograph: 'photo'
};

/** The pictogram for a kind tag or object type; anything unknown gets a plain box. */
export function sampleKind(tagOrType: string | null | undefined): SampleKind {
	return KIND_OF[(tagOrType ?? '').trim().toLowerCase()] ?? 'object';
}

/** A stable hue (0 to 359) for a theme name, so each franchise keeps its colours. */
export function themeHue(theme: string): number {
	let h = 2166136261;
	for (const c of theme.toLowerCase()) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
	return h % 360;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Break a title into at most `max` lines of about `width` characters, ending with an ellipsis if cut. */
export function wrapTitle(title: string, width = 34, max = 3): string[] {
	const lines: string[] = [];
	let line = '';
	for (const word of title.split(/\s+/).filter(Boolean)) {
		if (line && (line + ' ' + word).length > width) {
			lines.push(line);
			line = word;
		} else line = line ? `${line} ${word}` : word;
	}
	if (line) lines.push(line);
	if (lines.length <= max) return lines;
	const kept = lines.slice(0, max);
	kept[max - 1] = kept[max - 1].replace(/[\s,.;:]*$/, '') + '...';
	return kept;
}

/** Simple line drawings, centred on (0,0), about 360 units across. Stroke and fill come from the group. */
const SHAPES: Record<SampleKind, string> = {
	poster: '<rect x="-120" y="-170" width="240" height="340" rx="6"/><rect x="-95" y="-140" width="190" height="170" fill="none"/><path d="M-95 70h190M-95 100h140M-95 130h170"/>',
	figure: '<circle cx="0" cy="-120" r="42"/><path d="M-60 -60h120l-15 120h-90z"/><path d="M-60 -50l-45 110M60 -50l45 110M-35 60l-10 120M35 60l10 120"/>',
	costume: '<path d="M-70 -160l-90 60 40 60 40-25v225h160v-225l40 25 40-60-90-60c-10 30-40 45-70 45s-60-15-70-45z"/>',
	photo: '<rect x="-170" y="-130" width="340" height="260" rx="8"/><path d="M-150 100l90-110 60 70 40-40 110 80z"/><circle cx="90" cy="-60" r="28"/>',
	document: '<path d="M-120 -170h170l70 70v270h-240z"/><path d="M50 -170v70h70"/><path d="M-90 -60h180M-90 -20h180M-90 20h180M-90 60h130M-90 100h160"/>',
	vehicle: '<path d="M0 -180c55 55 70 140 50 230h-100c-20-90-5-175 50-230z"/><circle cx="0" cy="-60" r="24"/><path d="M-50 20l-50 80v50l55-35M50 20l50 80v50l-55-35M-30 50l-10 60h80l-10-60"/>',
	cards: '<rect x="-150" y="-120" width="170" height="240" rx="12" transform="rotate(-14)"/><rect x="-85" y="-120" width="170" height="240" rx="12"/><rect x="-20" y="-120" width="170" height="240" rx="12" transform="rotate(14)"/>',
	badge: '<circle cx="0" cy="0" r="160"/><circle cx="0" cy="0" r="120" fill="none"/><path d="M0 -70l20 45 50 5-38 33 11 49-43-25-43 25 11-49-38-33 50-5z"/>',
	lunchbox: '<rect x="-170" y="-90" width="340" height="230" rx="18"/><path d="M-60 -90v-50c0-20 120-20 120 0v50"/><path d="M-170 -20h340"/><rect x="-25" y="-35" width="50" height="30" rx="4"/>',
	record: '<circle cx="0" cy="0" r="170"/><circle cx="0" cy="0" r="130" fill="none"/><circle cx="0" cy="0" r="90" fill="none"/><circle cx="0" cy="0" r="40"/><circle cx="0" cy="0" r="8" fill="none"/>',
	game: '<path d="M-150 -40c0-50 50-70 100-55h100c50-15 100 5 100 55l20 110c5 45-45 60-70 25l-40-50h-120l-40 50c-25 35-75 20-70-25z"/><path d="M-95 -20v60M-125 10h60"/><circle cx="85" cy="-10" r="14"/><circle cx="115" cy="25" r="14"/>',
	mug: '<path d="M-130 -130h200v230c0 30-25 50-55 50h-90c-30 0-55-20-55-50z"/><path d="M70 -80h30c40 0 60 30 60 70s-20 70-60 70h-30"/><path d="M-95 -160c0-20 20-20 20-40M-25 -160c0-20 20-20 20-40"/>',
	ticket: '<path d="M-180 -90h360v60a30 30 0 0 0 0 60v60h-360v-60a30 30 0 0 0 0-60z"/><path d="M90 -90v180" stroke-dasharray="12 12"/><path d="M-140 -30h180M-140 10h150M-140 50h110"/>',
	food: '<path d="M-100 -120h200l-25 290h-150z"/><path d="M-115 -150h230v30h-230z"/><path d="M20 -150l40-60h40"/><path d="M-80 -20h160"/>',
	artwork: '<rect x="-150" y="-160" width="300" height="230" rx="4"/><path d="M-130 50l80-110 60 70 40-40 80 80"/><path d="M-100 70l-60 120M100 70l60 120M0 70v110"/>',
	prop: '<path d="M-170 20h170l60-40h80v80h-80l-60-20h-60l-30 120h-60l10-120h-30z"/><circle cx="150" cy="20" r="18"/>',
	object: '<path d="M0 -170l160 80v180l-160 80-160-80v-180z"/><path d="M-160 -90l160 80 160-80M0 -10v180"/>'
};

export interface SampleImageInput {
	title: string;
	/** Franchise or theme, shown at the top and used for the colours. */
	theme: string;
	kind: SampleKind;
	width?: number;
	height?: number;
}

/** An SVG card for one sample object: theme colours, a kind outline and the title. */
export function sampleImageSvg({ title, theme, kind, width = 1200, height = 900 }: SampleImageInput): string {
	const hue = themeHue(theme);
	const bg1 = `hsl(${hue} 45% 22%)`;
	const bg2 = `hsl(${(hue + 40) % 360} 55% 38%)`;
	const ink = `hsl(${hue} 70% 88%)`;
	const lines = wrapTitle(title, 40);
	const titleY = height - 70 - (lines.length - 1) * 52;
	const font = "font-family=\"DejaVu Sans, Inter, sans-serif\"";
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient></defs>
<rect width="${width}" height="${height}" fill="url(#g)"/>
<g transform="translate(${width / 2} ${height * 0.42}) scale(${(height * 0.5) / 400})" fill="${ink}" fill-opacity="0.16" stroke="${ink}" stroke-width="10" stroke-linejoin="round" stroke-linecap="round">${SHAPES[kind]}</g>
<text x="60" y="80" ${font} font-size="34" font-weight="bold" letter-spacing="4" fill="${ink}">${esc(theme.toUpperCase())}</text>
${lines.map((l, i) => `<text x="60" y="${titleY + i * 52}" ${font} font-size="42" fill="#ffffff">${esc(l)}</text>`).join('\n')}
<text x="${width - 40}" y="${height - 24}" ${font} font-size="22" text-anchor="end" fill="${ink}" fill-opacity="0.8">Sample image</text>
</svg>`;
}
