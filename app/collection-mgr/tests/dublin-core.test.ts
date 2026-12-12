/**
 * Dublin Core mapping and output for the open API (src/lib/server/dublin-core.ts).
 */
import { describe, expect, it } from 'vitest';
import { DC_ELEMENTS, dublinCoreFormat, dublinCoreJson, dublinCoreListXml, dublinCoreRecord, dublinCoreXml, xmlEscape, type DcSource } from '../src/lib/server/dublin-core.ts';

const base: DcSource = {
	number: 'OBJ-000123',
	accessionNumber: '2026.1.1',
	title: 'Teapot & cosy',
	objectType: 'Teapot',
	maker: 'Example Pottery',
	dateMade: 'c. 1920',
	description: 'A brown glazed teapot.',
	inscription: 'Made in England',
	materials: ['Ceramic', 'Wool'],
	tags: ['Tea', 'Domestic life'],
	dimensions: '150 x 220 mm',
	dimensionsNote: null,
	creditLine: 'Gift of the Smith family, 2026',
	textRights: { label: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
	collection: 'Kitchen things',
	parentUrl: null,
	partUrls: ['https://example.org/api/v1/objects/OBJ-000124'],
	iiifManifest: 'https://example.org/api/v1/iiif/OBJ-000123/manifest',
	apiUrl: 'https://example.org/api/v1/objects/OBJ-000123',
	websiteUrl: null,
	publisher: 'Example Museum'
};

describe('Dublin Core mapping', () => {
	it('maps each public field to its Dublin Core element', () => {
		const r = dublinCoreRecord(base);
		expect(r.title).toEqual(['Teapot & cosy']);
		expect(r.creator).toEqual(['Example Pottery']);
		expect(r.subject).toEqual(['Tea', 'Domestic life']);
		expect(r.description).toEqual(['A brown glazed teapot.', 'Inscription: Made in England']);
		expect(r.publisher).toEqual(['Example Museum']);
		expect(r.date).toEqual(['c. 1920']);
		expect(r.type).toEqual(['PhysicalObject', 'Teapot']);
		expect(r.format).toEqual(['Ceramic', 'Wool', '150 x 220 mm']);
		expect(r.identifier).toEqual(['https://example.org/api/v1/objects/OBJ-000123', 'OBJ-000123', '2026.1.1']);
		expect(r.relation).toEqual(['Kitchen things', 'https://example.org/api/v1/objects/OBJ-000124', 'https://example.org/api/v1/iiif/OBJ-000123/manifest']);
		expect(r.rights).toEqual(['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/', 'Gift of the Smith family, 2026']);
	});

	it('leaves out empty elements and keeps the standard element order', () => {
		const r = dublinCoreRecord({ ...base, maker: null, tags: [], dateMade: '  ', inscription: null, textRights: null, creditLine: null });
		expect(r.creator).toBeUndefined();
		expect(r.subject).toBeUndefined();
		expect(r.date).toBeUndefined();
		expect(r.rights).toBeUndefined();
		expect(r.contributor).toBeUndefined();
		const order = Object.keys(r);
		expect(order).toEqual(DC_ELEMENTS.filter((e) => order.includes(e)));
	});

	it('puts the website page first among the identifiers when the website is published', () => {
		expect(dublinCoreRecord({ ...base, websiteUrl: 'https://museum.example.org/objects/OBJ-000123/' }).identifier?.[0]).toBe('https://museum.example.org/objects/OBJ-000123/');
	});

	it('does not repeat a value within an element', () => {
		expect(dublinCoreRecord({ ...base, objectType: 'PhysicalObject' }).type).toEqual(['PhysicalObject']);
	});
});

describe('Dublin Core output', () => {
	it('writes JSON-LD with the Dublin Core vocabulary and the API address as @id', () => {
		const j = dublinCoreJson(dublinCoreRecord(base), base.apiUrl);
		expect(j['@context']).toEqual({ '@vocab': 'http://purl.org/dc/elements/1.1/' });
		expect(j['@id']).toBe(base.apiUrl);
		expect(j.title).toEqual(['Teapot & cosy']);
	});

	it('writes oai_dc XML with escaped values', () => {
		const x = dublinCoreXml(dublinCoreRecord(base));
		expect(x.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
		expect(x).toContain('<oai_dc:dc xmlns:oai_dc="http://www.openarchives.org/OAI/2.0/oai_dc/" xmlns:dc="http://purl.org/dc/elements/1.1/"');
		expect(x).toContain('<dc:title>Teapot &amp; cosy</dc:title>');
		expect(x.indexOf('<dc:title>')).toBeLessThan(x.indexOf('<dc:creator>'));
		expect(x).not.toContain('<dc:contributor>');
	});

	it('removes characters XML cannot hold and escapes markup', () => {
		expect(xmlEscape('a\u0001b <script>"x"</script>')).toBe('ab &lt;script&gt;&quot;x&quot;&lt;/script&gt;');
	});

	it('wraps a list in a records element with the paging facts', () => {
		const x = dublinCoreListXml([dublinCoreRecord(base)], { total: 1, page: 1, pageSize: 20, pages: 1, next: null, prev: null });
		expect(x).toContain('total="1" page="1" pageSize="20" pages="1">');
		expect(x).not.toContain('next=');
		expect(x.match(/<oai_dc:dc>/g)).toHaveLength(1);
		expect(dublinCoreListXml([], { total: 0, page: 1, pageSize: 20, pages: 1, next: null, prev: null })).toContain('pages="1">\n</records>');
	});
});

describe('Dublin Core format choice', () => {
	const u = (q = '') => new URL(`https://example.org/api/v1/dublin-core/OBJ-1${q}`);
	it('gives JSON unless XML is asked for', () => {
		expect(dublinCoreFormat(u(), null)).toBe('json');
		expect(dublinCoreFormat(u(), '*/*')).toBe('json');
		expect(dublinCoreFormat(u(), 'application/xml')).toBe('xml');
		expect(dublinCoreFormat(u(), 'text/xml, application/json')).toBe('json');
	});
	it('lets the format parameter win over the Accept header', () => {
		expect(dublinCoreFormat(u('?format=xml'), 'application/json')).toBe('xml');
		expect(dublinCoreFormat(u('?format=json'), 'application/xml')).toBe('json');
		expect(dublinCoreFormat(u('?format=csv'), null)).toBe('format must be json or xml.');
	});
});
