/**
 * Site data for the templates. The staff app writes site-data.json before each
 * build from the public view only (Public records, Public images, no
 * valuations, contact details or staff notes). Templates never touch the
 * database.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Marked } from 'marked';

export interface Licence {
	label: string;
	code: string | null;
	url: string | null;
	holder?: string | null;
}
export interface SiteImage {
	id: number;
	alt: string;
	caption: string | null;
	width: number | null;
	height: number | null;
	thumb: string;
	medium: string;
	large: string;
	original: string | null;
	licence: Licence | null;
}
export interface SiteStory {
	id: number;
	title: string;
	body: string;
	storyteller: string | null;
	imageId: number | null;
	/** User fields switched on for the website; optional so older snapshots still build. */
	custom?: SiteField[];
	date: string;
}
export interface SiteAttachment {
	id: number;
	title: string;
	description: string | null;
	url: string;
	filename: string;
	type: string;
	size: string;
	pages: number | null;
	preview: string | null;
}
export interface SiteObject {
	number: string;
	accessionNumber: string | null;
	sortKey: string;
	title: string;
	description: string | null;
	objectType: string | null;
	materials: string[];
	tags: string[];
	maker: string | null;
	dateMade: string | null;
	yearFrom: number | null;
	yearTo: number | null;
	size: string | null;
	dimensionsNote: string | null;
	creditLine: string | null;
	inscription: string | null;
	parent: string | null;
	parts: string[];
	group: number | null;
	onDisplayAt: string | null;
	/** User fields shown on the website; `section` says which part of the page they go with. */
	custom: SiteField[];
	images: SiteImage[];
	stories: SiteStory[];
	attachments: SiteAttachment[];
	updatedAt: string;
}
export interface SiteGroup {
	id: number;
	name: string;
	description: string | null;
	/** User fields on collections (older snapshots lack it). */
	custom?: SiteField[];
	objects: string[];
}
/** One user field value. Older snapshots have only label and value. */
export interface SiteField {
	code?: string;
	label: string;
	value: string;
	section?: string;
	link?: boolean;
}
export interface SiteSettings {
	orgName: string;
	initials: string;
	tagline: string;
	introText: string;
	aboutTitle: string;
	aboutText: string;
	footerText: string;
	siteUrl: string;
	headerColour: string;
	accentColour: string;
	logoLight: string | null;
	logoDark: string | null;
	featuredCount: number;
	/** Objects per page on the Objects list and collection pages (older snapshots lack it). */
	objectsPerPage?: number;
	gridDensity: 'comfortable' | 'compact' | 'table';
	imagePosition: 'left' | 'top';
	textLicence: Licence | null;
}
export interface SiteData {
	generatedAt: string;
	site: SiteSettings;
	objects: SiteObject[];
	groups: SiteGroup[];
}

const file = resolve(process.env.SITE_DATA_FILE || 'sample-data.json');
export const data: SiteData = JSON.parse(readFileSync(file, 'utf8'));
// Snapshots from before stories and attachments existed have neither.
for (const o of data.objects) {
	o.stories ??= [];
	o.attachments ??= [];
}
export const site = data.site;

export const objectByNumber = new Map(data.objects.map((o) => [o.number, o]));
export const groupById = new Map(data.groups.map((g) => [g.id, g]));

/** A site relative link that respects the base path (when the site lives in a sub folder). */
export function url(path: string): string {
	const base = import.meta.env.BASE_URL.replace(/\/$/, '');
	return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Object page address: stable, based on the permanent object number. */
export const objectUrl = (number: string) => url(`/objects/${encodeURIComponent(number)}/`);
/** The site address of a collection group's page. */
export const groupUrl = (id: number) => url(`/collections/${id}/`);

/** Markdown from Settings (intro, About). Raw HTML is shown as text, never run. */
const md = new Marked({ gfm: true, breaks: true });
md.use({
	renderer: {
		html({ text }) {
			return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
		}
	}
});
/** Markdown from Settings to HTML, with raw HTML shown as text and only web, mail and site links kept. */
export function markdown(text: string | null | undefined): string {
	if (!text) return '';
	const html = md.parse(text, { async: false }) as string;
	// Links may only be web, mail or site links.
	return html.replace(/href="(?!https?:|mailto:|\/|#)[^"]*"/gi, 'href="#"');
}

/** Plain text with paragraphs and line breaks, safely escaped. */
export function paragraphs(text: string | null | undefined): string {
	if (!text) return '';
	const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	return esc
		.split(/\n{2,}/)
		.map((p) => `<p>${p.replace(/\n/g, '<br />')}</p>`)
		.join('');
}

/** White or near black text, whichever reads better on a colour. */
export function readableOn(hex: string): string {
	const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
	if (!m) return '#ffffff';
	const n = parseInt(m[1], 16);
	const lin = (c: number) => {
		const v = c / 255;
		return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	};
	const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
	return L > 0.45 ? '#111111' : '#ffffff';
}

/** A short summary for cards and share previews. */
export function summary(text: string | null | undefined, max = 160): string {
	if (!text) return '';
	const t = text.replace(/\s+/g, ' ').trim();
	return t.length > max ? `${t.slice(0, max - 1).replace(/\s+\S*$/, '')}...` : t;
}

/** An object's primary image (the first one), or null. */
export const primaryImage = (o: SiteObject) => o.images[0] ?? null;

/** A licence as shown under images, for example "Attribution 4.0 (CC BY 4.0)". */
export function licenceText(l: Licence | null): string {
	if (!l) return '';
	return l.code && l.code !== l.label ? `${l.label} (${l.code})` : l.label;
}

/** Every published story with its object, newest object order kept. */
export const allStories = data.objects.flatMap((o) => o.stories.map((story) => ({ story, object: o })));

/** The story's chosen image, or else the object's primary image. */
export function storyImage(o: SiteObject, st: SiteStory): SiteImage | null {
	return (st.imageId ? o.images.find((i) => i.id === st.imageId) : null) ?? o.images[0] ?? null;
}

/** Plain text of a Markdown story, for summaries. */
export function plainText(md: string): string {
	return md
		.replace(/^#+\s*/gm, '')
		.replace(/^>\s?/gm, '')
		.replace(/^\s*([-*+]|\d+\.)\s+/gm, '')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/[*_`]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

/** Sorted unique values for filters. */
export function uniqueSorted(values: (string | null | undefined)[]): string[] {
	return [...new Set(values.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b));
}

/** Objects per page on the Objects list and collection pages (a Website setting). */
export const perPage = Math.min(200, Math.max(12, Math.round(site.objectsPerPage ?? 48)));

/** Split a list into pages of `perPage`; always at least one (possibly empty) page. */
export function pagesOf<T>(list: T[]): T[][] {
	const pages: T[][] = [];
	for (let i = 0; i < list.length; i += perPage) pages.push(list.slice(i, i + perPage));
	return pages.length ? pages : [[]];
}

/** Address of page `n` (from 1) of a paged list whose first page is at `first`. */
export function pageUrl(first: string, n: number): string {
	return n <= 1 ? first : `${first.replace(/\/$/, '')}/page/${n}/`;
}

/** Table view columns for object lists (after the picture), shared by the Objects list and collection pages. */
export const OBJECT_COLS = 'minmax(0, 2fr) minmax(7rem, 0.8fr) minmax(0, 1fr) minmax(0, 1.4fr)';
export const OBJECT_HEADS = ['Title', 'Number', 'x:Type', 'x:Maker and date'];
