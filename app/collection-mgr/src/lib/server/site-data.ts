/**
 * The website snapshot: everything the Astro build needs, read only from the
 * public view (public_object, public_media, public_collection_group,
 * public_location; see migration 0004). Nothing here may read the base tables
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
import { db, schema } from './db';
import { getSettings } from './settings';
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
	custom: { label: string; value: string }[];
	images: SiteImage[];
	updatedAt: string;
}

export interface SiteGroup {
	id: number;
	name: string;
	description: string | null;
	objects: string[];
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
		gridDensity: 'comfortable' | 'compact';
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
const s = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));
const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export async function buildSnapshot(): Promise<{ snapshot: SiteSnapshot; files: SiteFile[] }> {
	const { branding, website, regional, customFields, licensing, mediaSizes } = await getSettings(
		'branding',
		'website',
		'regional',
		'customFields',
		'licensing',
		'mediaSizes'
	);
	const units = regional.units as Units;
	const dateFormat = regional.dateFormat as DateFormat;

	const objectRows = (await db().execute(sql`SELECT * FROM public_object ORDER BY accession_sort_key NULLS LAST, object_number`)) as unknown as Row[];
	const mediaRows = (await db().execute(sql`SELECT * FROM public_media ORDER BY object_id, is_primary DESC, sort_order, id`)) as unknown as Row[];
	const groupRows = (await db().execute(sql`SELECT * FROM public_collection_group ORDER BY name`)) as unknown as Row[];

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

	const customDefs = [
		['custom_text_1', customFields.text1, false],
		['custom_text_2', customFields.text2, false],
		['custom_text_3', customFields.text3, false],
		['custom_date_1', customFields.date1, true],
		['custom_date_2', customFields.date2, true]
	] as const;

	const objects: SiteObject[] = objectRows.map((r) => {
		const id = Number(r.id);
		const custom: { label: string; value: string }[] = [];
		for (const [col, def, isDate] of customDefs) {
			const v = r[col];
			if (v === null || v === undefined || v === '' || !def.label) continue;
			custom.push({ label: def.label, value: isDate ? formatDay(String(v).slice(0, 10), dateFormat) : String(v) });
		}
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
			updatedAt: new Date(String(r.updated_at)).toISOString()
		};
	});

	const groups: SiteGroup[] = groupRows.map((g) => ({
		id: Number(g.id),
		name: String(g.name),
		description: s(g.description),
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
