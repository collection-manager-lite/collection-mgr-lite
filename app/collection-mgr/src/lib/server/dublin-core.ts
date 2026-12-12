/**
 * Dublin Core for the open API: turns a Public object into a Simple Dublin Core record
 * (the 15 elements of the DCMI Element Set 1.1) as JSON-LD or as oai_dc XML.
 *
 * Logic: api.ts reads the object through the public views and hands a plain `DcSource` to
 * `dublinCoreRecord`, so nothing here can reach a Private or Restricted value. Every element
 * is a list of strings, in the standard element order, and empty elements are left out. User
 * fields are not mapped: they have no fixed meaning, so an Admin's field could land in the
 * wrong element. The full mapping is in docs/dublin-core.md and the Open API help topic.
 *
 * Links: https://www.dublincore.org/specifications/dublin-core/dces/ ,
 * http://www.openarchives.org/OAI/2.0/oai_dc.xsd , docs/adr/0019-dublin-core-in-the-open-api.md
 */

/** The Dublin Core 1.1 element namespace. */
export const DC_NS = 'http://purl.org/dc/elements/1.1/';
/** The OAI-PMH oai_dc container namespace, the usual wrapper for Simple Dublin Core in XML. */
export const OAI_DC_NS = 'http://www.openarchives.org/OAI/2.0/oai_dc/';
const OAI_DC_XSD = 'http://www.openarchives.org/OAI/2.0/oai_dc.xsd';

/** The 15 Dublin Core elements, in the order of the DCMI Element Set. */
export const DC_ELEMENTS = [
	'title',
	'creator',
	'subject',
	'description',
	'publisher',
	'contributor',
	'date',
	'type',
	'format',
	'identifier',
	'source',
	'language',
	'relation',
	'coverage',
	'rights'
] as const;

/** One Dublin Core element name. */
export type DcElement = (typeof DC_ELEMENTS)[number];

/** A Simple Dublin Core record: each element present holds one or more strings. */
export type DcRecord = Partial<Record<DcElement, string[]>>;

/** The public facts about one object that the Dublin Core mapping reads. */
export interface DcSource {
	number: string;
	accessionNumber: string | null;
	title: string;
	objectType: string | null;
	maker: string | null;
	dateMade: string | null;
	description: string | null;
	inscription: string | null;
	materials: string[];
	tags: string[];
	/** Dimensions already written out in the collection's units, for example "120 x 80 mm". */
	dimensions: string | null;
	dimensionsNote: string | null;
	creditLine: string | null;
	textRights: { label: string; url: string | null } | null;
	collection: string | null;
	/** Open API address of the whole this object is part of. */
	parentUrl: string | null;
	/** Open API addresses of this object's parts. */
	partUrls: string[];
	iiifManifest: string | null;
	apiUrl: string;
	websiteUrl: string | null;
	/** The organisation name from Settings, Branding. */
	publisher: string;
}

/** The DCMI Type Vocabulary term for a museum object. */
const PHYSICAL_OBJECT = 'PhysicalObject';

const clean = (v: string | null | undefined) => (v ?? '').trim();

/**
 * Map one Public object to Simple Dublin Core. Mapping (also in docs/dublin-core.md):
 * title = title; creator = maker; subject = tags; description = description, then the
 * inscription; publisher = organisation name; date = date made; type = PhysicalObject and the
 * object type; format = materials, dimensions and the dimensions note; identifier = website
 * page, API address, object number and accession number; relation = collection, the whole
 * it is part of, its parts and its IIIF manifest; rights = object text licence and credit line.
 * contributor, source, language and coverage have no matching field and are left out.
 */
export function dublinCoreRecord(o: DcSource): DcRecord {
	const r: Record<string, (string | null | undefined)[]> = {
		title: [o.title],
		creator: [o.maker],
		subject: o.tags,
		description: [o.description, o.inscription ? `Inscription: ${clean(o.inscription)}` : null],
		publisher: [o.publisher],
		date: [o.dateMade],
		type: [PHYSICAL_OBJECT, o.objectType],
		format: [...o.materials, o.dimensions, o.dimensionsNote],
		identifier: [o.websiteUrl, o.apiUrl, o.number, o.accessionNumber],
		relation: [o.collection, o.parentUrl, ...o.partUrls, o.iiifManifest],
		rights: [o.textRights?.label, o.textRights?.url, o.creditLine]
	};
	const out: DcRecord = {};
	for (const el of DC_ELEMENTS) {
		// Drop blanks and repeats (an object type could also be a tag, a URL could equal a label).
		const values = [...new Set((r[el] ?? []).map(clean).filter(Boolean))];
		if (values.length) out[el] = values;
	}
	return out;
}

/** The JSON-LD context that makes the plain element names Dublin Core terms. */
export const DC_JSONLD_CONTEXT = { '@vocab': DC_NS };

/** One record as JSON-LD: `@id` is its open API address, then the elements in order. */
export function dublinCoreJson(record: DcRecord, id: string) {
	return { '@context': DC_JSONLD_CONTEXT, '@id': id, ...record };
}

// XML 1.0 refuses most control characters even when escaped, so they are removed rather than kept.
// eslint-disable-next-line no-control-regex
const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

/** Escape text for XML element content or a double quoted attribute. */
export function xmlEscape(v: string) {
	return v.replace(INVALID_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const NS_ATTRS = `xmlns:oai_dc="${OAI_DC_NS}" xmlns:dc="${DC_NS}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="${OAI_DC_NS} ${OAI_DC_XSD}"`;

function recordXml(record: DcRecord, declareNamespaces: boolean, indent: string) {
	const lines = DC_ELEMENTS.flatMap((el) => (record[el] ?? []).map((v) => `${indent}  <dc:${el}>${xmlEscape(v)}</dc:${el}>`));
	return `${indent}<oai_dc:dc${declareNamespaces ? ` ${NS_ATTRS}` : ''}>\n${lines.join('\n')}\n${indent}</oai_dc:dc>`;
}

/** One record as an oai_dc XML document, valid against the OAI-PMH oai_dc schema. */
export function dublinCoreXml(record: DcRecord) {
	return `<?xml version="1.0" encoding="UTF-8"?>\n${recordXml(record, true, '')}\n`;
}

/** Paging facts written on the `records` element of a list. */
export interface DcPage {
	total: number;
	page: number;
	pageSize: number;
	pages: number;
	next: string | null;
	prev: string | null;
}

/**
 * A page of records as XML: a plain `records` element carrying the paging facts, holding one
 * oai_dc:dc element per object (each one valid oai_dc on its own).
 */
export function dublinCoreListXml(records: DcRecord[], page: DcPage) {
	const attrs = Object.entries(page)
		.filter(([, v]) => v !== null)
		.map(([k, v]) => ` ${k}="${xmlEscape(String(v))}"`)
		.join('');
	const body = records.map((r) => recordXml(r, false, '  ')).join('\n');
	return `<?xml version="1.0" encoding="UTF-8"?>\n<records ${NS_ATTRS}${attrs}>\n${body}${body ? '\n' : ''}</records>\n`;
}

/** The output a Dublin Core request asked for. */
export type DcFormat = 'json' | 'xml';

/**
 * Choose JSON or XML: the `format` query wins, then an Accept header that asks for XML and not
 * JSON, and JSON otherwise. Returns a plain language error message for an unknown format.
 */
export function dublinCoreFormat(url: URL, accept: string | null): DcFormat | string {
	const f = url.searchParams.get('format');
	if (f !== null) return f === 'json' || f === 'xml' ? f : 'format must be json or xml.';
	const a = (accept ?? '').toLowerCase();
	return a.includes('xml') && !a.includes('json') ? 'xml' : 'json';
}
