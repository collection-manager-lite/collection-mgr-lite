/**
 * The website snapshot: everything the Astro build needs, read only from the
 * public view (public_object, public_media, public_collection_group,
 * public_location; see migration 0004; public_story and public_attachment,
 * see migration 0006; public_user_field, see migration 0020). Nothing here may read the base tables
 * for collection data, so Private and Restricted records, valuations, contact
 * details and staff notes can never reach the website.
 *
 * Values are formatted here (dates, units, licences) using the Admin's
 * Regional settings, so the templates stay simple.
 */
import { sql } from 'drizzle-orm';
import { extname } from 'node:path';
import { formatDay, type DateFormat } from '#lib/format.ts';
import { describeSize, type Units } from '#lib/units.ts';
import { typeLabel } from './attachments';
import { db, schema } from './db';
import { getSettings } from './settings';
import { publicUserFields } from './user-fields';
import { displayUserFieldValue, safeLink, type UserFieldRecord } from '#lib/user-fields.ts';
import { eq } from 'drizzle-orm';

export interface SiteImage {
	id: number;
	alt: string;
	caption: string | null;
	width: number | null;
	height: number | null;
	/** Site relative URLs, for example /media/12/medium.webp */
	thumb: string;
	medium: string;
	large: string;
	original: string | null;
	licence: { label: string; code: string | null; url: string | null; holder: string | null } | null;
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
	/** User fields switched on for the website, in section and field order. */
	custom: SiteField[];
	images: SiteImage[];
	stories: SiteStory[];
	attachments: SiteAttachment[];
	updatedAt: string;
}

export interface SiteStory {
	id: number;
	title: string;
	/** Markdown; the website renders it with raw HTML escaped. */
	body: string;
	storyteller: string | null;
	/** Id of one of the object's public images, if one was chosen and is public. */
	imageId: number | null;
	/** User fields switched on for the website (section details or more). */
	custom: SiteField[];
	date: string;
}

export interface SiteAttachment {
	id: number;
	title: string;
	description: string | null;
	/** Site relative URL of the file, for example /files/7/deed-of-gift.pdf */
	url: string;
	filename: string;
	type: string;
	size: string;
	pages: number | null;
	preview: string | null;
}

export interface SiteGroup {
	id: number;
	name: string;
	description: string | null;
	/** User fields on collections switched on for the website. */
	custom: SiteField[];
	objects: string[];
}

/** One user field value on the website. `section` decides where the page shows it; `link` marks a safe web address. */
export interface SiteField {
	code: string;
	label: string;
	value: string;
	section: string;
	link: boolean;
}

export interface SiteSnapshot {
	generatedAt: string;
	site: {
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
		objectsPerPage: number;
		gridDensity: 'comfortable' | 'compact' | 'table';
		imagePosition: 'left' | 'top';
		textLicence: { label: string; code: string | null; url: string | null } | null;
	};
	objects: SiteObject[];
	groups: SiteGroup[];
}

/** A file the build must copy from the media folder into the site. */
export interface SiteFile {
	from: string;
	to: string;
}

type Row = Record<string, unknown>;

/** File names on the website: letters, digits, dot, dash and underscore only. */
function safeName(name: string) {
	const ext = extname(name).toLowerCase();
	const base =
		name
			.slice(0, name.length - extname(name).length)
			.normalize('NFKD')
			.replace(/[^\w.-]+/g, '-')
			.replace(/-+/g, '-')
			.replace(/^[-.]+|[-.]+$/g, '')
			.toLowerCase()
			.slice(0, 80) || 'document';
	return base + ext.replace(/[^.\w]/g, '');
}

function humanSize(bytes: number) {
	if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
	return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
const s = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));
const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** Read the public views into the snapshot the Astro website is built from, plus the media files to copy in. */
export async function buildSnapshot(): Promise<{ snapshot: SiteSnapshot; files: SiteFile[] }> {
	const { branding, website, regional, licensing, mediaSizes } = await getSettings('branding', 'website', 'regional', 'licensing', 'mediaSizes');
	// Only fields switched on for the website, from the public view (restricted and retired fields are never in it).
	const fieldDefs = (await publicUserFields()).filter((f) => f.showOnWebsite);
	const units = regional.units as Units;
	const dateFormat = regional.dateFormat as DateFormat;

	const objectRows = (await db().execute(sql`SELECT * FROM public_object ORDER BY accession_sort_key NULLS LAST, object_number`)) as unknown as Row[];
	const mediaRows = (await db().execute(sql`SELECT * FROM public_media ORDER BY object_id, is_primary DESC, sort_order, id`)) as unknown as Row[];
	const groupRows = (await db().execute(sql`SELECT * FROM public_collection_group ORDER BY name`)) as unknown as Row[];
	const storyRows = (await db().execute(sql`SELECT * FROM public_story ORDER BY object_id, sort_order, id`)) as unknown as Row[];
	const attachmentRows = (await db().execute(sql`SELECT * FROM public_attachment ORDER BY object_id, sort_order, id`)) as unknown as Row[];

	const numberById = new Map<number, string>(objectRows.map((r) => [Number(r.id), String(r.object_number)]));
	const files: SiteFile[] = [];
	const imagesByObject = new Map<number, SiteImage[]>();
	for (const m of mediaRows) {
		const der = (m.derivatives ?? {}) as Record<string, { path: string }>;
		if (!der.thumb || !der.medium || !der.large) continue;
		const id = Number(m.id);
		const url = (size: string) => `/media/${id}/${size}${extname(der[size].path)}`;
		for (const size of ['thumb', 'medium', 'large']) files.push({ from: der[size].path, to: url(size).slice(1) });
		let original: string | null = null;
		if (mediaSizes.allowPublicOriginal && m.original_path) {
			original = `/media/${id}/original${extname(String(m.original_path))}`;
			files.push({ from: String(m.original_path), to: original.slice(1) });
		}
		const list = imagesByObject.get(Number(m.object_id)) ?? [];
		list.push({
			id,
			alt: s(m.alt_text) ?? '',
			caption: s(m.caption),
			width: n(m.width),
			height: n(m.height),
			thumb: url('thumb'),
			medium: url('medium'),
			large: url('large'),
			original,
			licence: m.rights_label ? { label: String(m.rights_label), code: s(m.rights_code), url: s(m.rights_url), holder: s(m.rights_holder) } : null
		});
		imagesByObject.set(Number(m.object_id), list);
	}

	/** Website user field values of one record, in section and field order, formatted for reading. */
	const siteFields = (record: UserFieldRecord, values: unknown): SiteField[] => {
		const v = (values ?? {}) as Record<string, string | number | boolean>;
		const out: SiteField[] = [];
		for (const f of fieldDefs) {
			if (f.recordType !== record || v[f.code] === undefined) continue;
			const value = displayUserFieldValue(f, v[f.code], (d) => formatDay(d, dateFormat));
			if (!value) continue;
			out.push({ code: f.code, label: f.name, value, section: f.section, link: f.dataType === 'link' && safeLink(value) });
		}
		return out;
	};

	const storiesByObject = new Map<number, SiteStory[]>();
	for (const r of storyRows) {
		const list = storiesByObject.get(Number(r.object_id)) ?? [];
		list.push({
			id: Number(r.id),
			title: String(r.title),
			body: String(r.body ?? ''),
			storyteller: s(r.storyteller),
			imageId: n(r.featured_media_id),
			custom: siteFields('story', r.website_fields),
			date: formatDay(new Date(String(r.created_at)).toISOString().slice(0, 10), dateFormat)
		});
		storiesByObject.set(Number(r.object_id), list);
	}

	const attachmentsByObject = new Map<number, SiteAttachment[]>();
	for (const r of attachmentRows) {
		const id = Number(r.id);
		const filename = String(r.original_filename);
		const url = `/files/${id}/${safeName(filename)}`;
		files.push({ from: String(r.path), to: url.slice(1) });
		let preview: string | null = null;
		if (r.preview_path) {
			preview = `/files/${id}/preview.webp`;
			files.push({ from: String(r.preview_path), to: preview.slice(1) });
		}
		const list = attachmentsByObject.get(Number(r.object_id)) ?? [];
		list.push({
			id,
			title: String(r.title),
			description: s(r.description),
			url,
			filename,
			type: typeLabel(filename),
			size: humanSize(Number(r.size)),
			pages: n(r.page_count),
			preview
		});
		attachmentsByObject.set(Number(r.object_id), list);
	}

	const objects: SiteObject[] = objectRows.map((r) => {
		const id = Number(r.id);
		const custom = siteFields('object', r.website_fields);
		const size = describeSize(
			{ heightMm: n(r.height_mm), widthMm: n(r.width_mm), depthMm: n(r.depth_mm), weightG: n(r.weight_g) },
			units
		);
		return {
			number: String(r.object_number),
			accessionNumber: s(r.accession_number),
			sortKey: String(r.accession_sort_key ?? r.object_number),
			title: String(r.title),
			description: s(r.description),
			objectType: s(r.object_type),
			materials: (r.materials as string[]) ?? [],
			tags: (r.subject_tags as string[]) ?? [],
			maker: s(r.maker),
			dateMade: s(r.date_made),
			yearFrom: n(r.date_made_from),
			yearTo: n(r.date_made_to),
			size: size || null,
			dimensionsNote: s(r.dimensions_note),
			creditLine: s(r.credit_line),
			inscription: s(r.inscription),
			parent: r.parent_id ? (numberById.get(Number(r.parent_id)) ?? null) : null,
			parts: objectRows.filter((c) => Number(c.parent_id) === id).map((c) => String(c.object_number)),
			group: n(r.collection_group_id),
			onDisplayAt: website.showDisplayLocation ? s(r.display_location_name) : null,
			custom,
			images: imagesByObject.get(id) ?? [],
			stories: storiesByObject.get(id) ?? [],
			attachments: attachmentsByObject.get(id) ?? [],
			updatedAt: new Date(String(r.updated_at)).toISOString()
		};
	});

	const groups: SiteGroup[] = groupRows.map((g) => ({
		id: Number(g.id),
		name: String(g.name),
		description: s(g.description),
		custom: siteFields('collection', g.website_fields),
		objects: objects.filter((o) => o.group === Number(g.id)).map((o) => o.number)
	}));

	let textLicence: SiteSnapshot['site']['textLicence'] = null;
	if (licensing.objectTextRightsId) {
		const [r] = await db().select().from(schema.rights).where(eq(schema.rights.id, licensing.objectTextRightsId));
		if (r) textLicence = { label: r.label, code: r.licenceCode, url: r.url };
	}

	const logo = (rel: string | null, mode: string) => {
		if (!rel) return null;
		const to = `brand/logo-${mode}${extname(rel)}`;
		files.push({ from: rel, to });
		return `/${to}`;
	};

	return {
		snapshot: {
			generatedAt: new Date().toISOString(),
			site: {
				orgName: branding.orgName,
				initials: branding.initials,
				tagline: website.tagline,
				introText: website.introText,
				aboutTitle: website.aboutTitle || 'About',
				aboutText: website.aboutText,
				footerText: branding.footerText,
				siteUrl: website.siteUrl,
				headerColour: branding.websiteUsesHeaderColour ? branding.headerColour : branding.websiteHeaderColour,
				accentColour: branding.accentColour,
				logoLight: logo(branding.logoLight, 'light'),
				logoDark: logo(branding.logoDark, 'dark'),
				featuredCount: website.featuredCount,
				objectsPerPage: website.objectsPerPage,
				gridDensity: website.gridDensity,
				imagePosition: website.imagePosition,
				textLicence
			},
			objects,
			groups
		},
		files
	};
}
