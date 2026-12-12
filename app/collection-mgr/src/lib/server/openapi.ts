/** The OpenAPI 3.1 description of the open API, served at /api/v1/openapi.json. */
import { API_VERSION, MAX_PAGE_SIZE } from './api';
import { DC_ELEMENTS } from './dublin-core';

const str = { type: 'string' };
const strN = { type: ['string', 'null'] };
const intN = { type: ['integer', 'null'] };
const num = { type: ['number', 'null'] };
const errorRef = { $ref: '#/components/schemas/Error' };
const json = (schema: unknown) => ({ 'application/json': { schema } });
const errors = {
	'401': { description: 'The key is missing (when keys are required), unknown or revoked.', content: json(errorRef) },
	'404': { description: 'Not found, or the open API is switched off.', content: json(errorRef) },
	'429': { description: 'Too many requests. Wait for the number of seconds in Retry-After.', content: json(errorRef) }
};

const listParams = [
	{ name: 'q', in: 'query', description: 'Words to find in the title, description, maker, numbers, type, materials or tags.', schema: str },
	{ name: 'type', in: 'query', description: 'Object type, exactly (ignoring capitals).', schema: str },
	{ name: 'maker', in: 'query', description: 'Part of the maker name.', schema: str },
	{ name: 'collection', in: 'query', description: 'Collection id, from /collections.', schema: { type: 'integer' } },
	{ name: 'hasImages', in: 'query', description: 'Only objects with at least one public image.', schema: { type: 'boolean' } },
	{ name: 'updatedSince', in: 'query', description: 'Only objects changed since this date or time (ISO 8601). Useful for harvesting.', schema: { type: 'string', format: 'date-time' } },
	{ name: 'sort', in: 'query', schema: { type: 'string', enum: ['accession', 'updated', 'title'], default: 'accession' } },
	{ name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
	{ name: 'pageSize', in: 'query', schema: { type: 'integer', minimum: 1, maximum: MAX_PAGE_SIZE, default: 20 } }
];

const formatParam = { name: 'format', in: 'query', description: 'json (JSON-LD, the default) or xml (oai_dc). Without it, an Accept header asking for XML and not JSON gives XML.', schema: { type: 'string', enum: ['json', 'xml'], default: 'json' } };
const dcContent = (schema: unknown) => ({ 'application/json': { schema }, 'application/xml': { schema: { type: 'string', description: 'oai_dc XML (http://www.openarchives.org/OAI/2.0/oai_dc/).' } } });

/** The OpenAPI 3.1 description of the open API, with this installation's address and name. */
export function openApiDocument(origin: string, orgName: string) {
	return {
		openapi: '3.1.0',
		info: {
			title: `${orgName} open collection API`,
			version: API_VERSION,
			description:
				'Read only data about the Public objects in this collection, made with Collection Manager Lite. It never includes valuations, contact details, staff notes or anything Private or Restricted. Image and document addresses are served by the API itself. Requests are limited per minute; the X-RateLimit-Limit and X-RateLimit-Remaining headers show where you are. Some collections ask for a key, sent in the X-API-Key header.',
			license: { name: 'Data: see each object and image rights statement' }
		},
		servers: [{ url: `${origin}/api/v1` }],
		security: [{}, { apiKey: [] }],
		paths: {
			'/objects': {
				get: {
					summary: 'List public objects',
					parameters: [
						...listParams
					],
					responses: { '200': { description: 'A page of objects.', content: json({ $ref: '#/components/schemas/ObjectPage' }) }, '400': { description: 'A parameter is not valid.', content: json(errorRef) }, ...errors }
				}
			},
			'/objects/{number}': {
				get: {
					summary: 'One public object, with images, stories and documents',
					parameters: [{ name: 'number', in: 'path', required: true, description: 'Object number, for example OBJ-000123.', schema: str }],
					responses: { '200': { description: 'The object.', content: json({ $ref: '#/components/schemas/Object' }) }, ...errors }
				}
			},
			'/collections': {
				get: { summary: 'Public collections', responses: { '200': { description: 'Collections.', content: json({ type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/Collection' } } } }) }, ...errors } }
			},
			'/locations': {
				get: { summary: 'Public display locations', responses: { '200': { description: 'Display locations (never stores).', content: json({ type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/Location' } } } }) }, ...errors } }
			},
			'/iiif/collection': {
				get: { summary: 'IIIF Presentation 3.0 collection of every public object with images', responses: { '200': { description: 'IIIF Collection.', content: { 'application/ld+json': {} } }, ...errors } }
			},
			'/iiif/{number}/manifest': {
				get: {
					summary: 'IIIF Presentation 3.0 manifest for one public object',
					parameters: [{ name: 'number', in: 'path', required: true, schema: str }],
					responses: { '200': { description: 'IIIF Manifest, one canvas per public image.', content: { 'application/ld+json': {} } }, ...errors }
				}
			},
			'/dublin-core': {
				get: {
					summary: 'List public objects as Simple Dublin Core records',
					description: 'Takes the same search, filter and paging parameters as /objects. In XML the records sit in a records element whose attributes give total, page, pageSize, pages, next and prev.',
					parameters: [...listParams, formatParam],
					responses: { '200': { description: 'A page of Dublin Core records.', content: dcContent({ $ref: '#/components/schemas/DublinCorePage' }) }, '400': { description: 'A parameter is not valid.', content: json(errorRef) }, ...errors }
				}
			},
			'/dublin-core/{number}': {
				get: {
					summary: 'One public object as a Simple Dublin Core record',
					parameters: [{ name: 'number', in: 'path', required: true, schema: str }, formatParam],
					responses: { '200': { description: 'The record.', content: dcContent({ $ref: '#/components/schemas/DublinCore' }) }, '400': { description: 'format is not json or xml.', content: json(errorRef) }, ...errors }
				}
			},
			'/media/{id}/{size}': {
				get: {
					summary: 'A public image file',
					parameters: [
						{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
						{ name: 'size', in: 'path', required: true, description: 'original only when the collection shares originals.', schema: { type: 'string', enum: ['thumb', 'medium', 'large', 'original'] } }
					],
					responses: { '200': { description: 'The image.', content: { 'image/*': {} } }, ...errors }
				}
			},
			'/attachments/{id}': {
				get: { summary: 'A public document (download)', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { '200': { description: 'The file.' }, ...errors } }
			},
			'/attachments/{id}/preview': {
				get: { summary: 'First page preview of a public PDF', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { '200': { description: 'WebP image.', content: { 'image/webp': {} } }, ...errors } }
			}
		},
		components: {
			securitySchemes: { apiKey: { type: 'apiKey', in: 'header', name: 'X-API-Key' } },
			schemas: {
				Error: { type: 'object', properties: { error: { type: 'object', properties: { status: { type: 'integer' }, message: str } } } },
				Rights: { type: ['object', 'null'], properties: { label: str, code: strN, url: strN, holder: strN } },
				Links: { type: 'object', properties: { self: str, iiifManifest: { ...strN, description: 'IIIF Presentation 3.0 manifest, when the object has public images.' }, dublinCore: { ...str, description: 'The object as a Simple Dublin Core record.' }, website: { ...strN, description: 'The object page on the public website, when it is published.' } } },
				ObjectSummary: {
					type: 'object',
					properties: {
						number: str,
						accessionNumber: strN,
						title: str,
						objectType: strN,
						maker: strN,
						dateMade: strN,
						yearFrom: intN,
						yearTo: intN,
						thumbnail: strN,
						updatedAt: { type: 'string', format: 'date-time' },
						links: { $ref: '#/components/schemas/Links' }
					}
				},
				ObjectPage: {
					type: 'object',
					properties: {
						total: { type: 'integer' },
						page: { type: 'integer' },
						pageSize: { type: 'integer' },
						pages: { type: 'integer' },
						links: { type: 'object', properties: { self: str, next: strN, prev: strN } },
						items: { type: 'array', items: { $ref: '#/components/schemas/ObjectSummary' } }
					}
				},
				Image: {
					type: 'object',
					properties: {
						id: { type: 'integer' },
						primary: { type: 'boolean' },
						alt: str,
						caption: strN,
						width: intN,
						height: intN,
						urls: { type: 'object', properties: { thumb: str, medium: str, large: str, original: str } },
						sizes: { type: 'object', additionalProperties: { type: 'object', properties: { width: intN, height: intN, mime: str } } },
						rights: { $ref: '#/components/schemas/Rights' }
					}
				},
				Story: {
					type: 'object',
					properties: {
						id: { type: 'integer' },
						title: str,
						storyteller: strN,
						markdown: str,
						html: { type: 'string', description: 'The Markdown as safe HTML; raw HTML in the text is escaped.' },
						imageId: { ...intN, description: 'Id of one of the object images.' },
						customFields: { type: 'array', description: 'Story user fields an Admin switched on for the open API.', items: { $ref: '#/components/schemas/UserField' } },
						createdAt: str,
						updatedAt: str
					}
				},
				Attachment: {
					type: 'object',
					properties: { id: { type: 'integer' }, title: str, description: strN, filename: str, type: str, mime: str, size: { type: 'integer' }, pages: intN, url: str, previewUrl: strN }
				},
				Object: {
					allOf: [
						{ $ref: '#/components/schemas/ObjectSummary' },
						{
							type: 'object',
							properties: {
								description: strN,
								materials: { type: 'array', items: str },
								tags: { type: 'array', items: str },
								dimensions: { type: 'object', properties: { heightMm: num, widthMm: num, depthMm: num, weightG: num, display: strN, note: strN } },
								creditLine: strN,
								inscription: strN,
								parent: { type: ['object', 'null'], properties: { number: str, link: str } },
								parts: { type: 'array', items: { type: 'object', properties: { number: str, link: str } } },
								collection: { type: ['object', 'null'], properties: { id: { type: 'integer' }, name: str } },
								onDisplayAt: strN,
								customFields: { type: 'array', description: 'User fields an Admin switched on for the open API.', items: { $ref: '#/components/schemas/UserField' } },
								textRights: { $ref: '#/components/schemas/Rights' },
								accessionedAt: strN,
								images: { type: 'array', items: { $ref: '#/components/schemas/Image' } },
								stories: { type: 'array', items: { $ref: '#/components/schemas/Story' } },
								attachments: { type: 'array', items: { $ref: '#/components/schemas/Attachment' } }
							}
						}
					]
				},
				Collection: { type: 'object', properties: { id: { type: 'integer' }, name: str, description: strN, customFields: { type: 'array', items: { $ref: '#/components/schemas/UserField' } }, objectCount: { type: 'integer' }, updatedAt: str, links: { type: 'object', properties: { objects: str } } } },
				UserField: {
					type: 'object',
					description: 'One user field value. id is the permanent field code; dates are YYYY-MM-DD, numbers are numbers and a ticked Yes/No is true.',
					properties: {
						id: { type: 'string', example: 'UF-0001' },
						label: str,
						type: { type: 'string', enum: ['text', 'longtext', 'number', 'date', 'boolean', 'choice', 'link'] },
						section: str,
						value: { type: ['string', 'number', 'boolean'] }
					}
				},
				DublinCore: {
					type: 'object',
					description: 'Simple Dublin Core (DCMI Element Set 1.1) as JSON-LD. Each element present is a list of strings; empty elements are left out.',
					properties: {
						'@context': { type: 'object', example: { '@vocab': 'http://purl.org/dc/elements/1.1/' } },
						'@id': { type: 'string', description: 'The object address in this API.' },
						...Object.fromEntries(DC_ELEMENTS.map((e) => [e, { type: 'array', items: str }]))
					}
				},
				DublinCorePage: {
					type: 'object',
					properties: {
						total: { type: 'integer' },
						page: { type: 'integer' },
						pageSize: { type: 'integer' },
						pages: { type: 'integer' },
						links: { type: 'object', properties: { self: str, next: strN, prev: strN } },
						items: { type: 'array', items: { $ref: '#/components/schemas/DublinCore' } }
					}
				},
				Location: { type: 'object', properties: { id: { type: 'integer' }, name: str, kind: strN, objectCount: { type: 'integer' } } }
			}
		}
	};
}
