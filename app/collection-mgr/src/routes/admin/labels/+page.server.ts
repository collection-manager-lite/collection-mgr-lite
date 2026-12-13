/**
 * Printable barcode and QR labels for the selected or filtered objects, on the chosen sheet.
 * Hazardous objects (any hazard) get the hazard warning sign on the left when the hazard icon is on.
 * Action `printed` records the print in the change history.
 */

import { availableSheets } from '#lib/labels.ts';
import { audit } from '#lib/server/audit.ts';
import { db, schema } from '#lib/server/db.ts';
import { filtersFromUrl } from '#lib/server/object-filters.ts';
import { matchingIds } from '#lib/server/objects.ts';
import { locationOptions } from '#lib/server/page-data.ts';
import { getSetting } from '#lib/server/settings.ts';
import { publicNumbers, websiteLinkContext } from '#lib/server/web-links.ts';
import { redirect } from '@sveltejs/kit';
import { and, asc, inArray, ne, sql } from 'drizzle-orm';

/** More than this and the browser struggles to lay out the print preview. */
const MAX_LABELS = 2000;

/**
 * Barcode labels for objects. Objects come from ?ids=1,2,3 (a selection or one
 * record) or, without ids, from the same filters as the Objects list.
 */
export async function load({ url, locals }) {
	if (!locals.user) redirect(303, '/admin/signin');
	const o = schema.object;
	const sp = url.searchParams;
	let ids = (sp.get('ids') ?? '')
		.split(',')
		.map(Number)
		.filter((n) => Number.isInteger(n) && n > 0);
	const fromFilters = ids.length === 0;
	if (fromFilters) {
		const { base, attention } = filtersFromUrl(sp, await locationOptions(), locals.user.role === 'admin');
		ids = await matchingIds({ ...base, attention }, MAX_LABELS + 1);
	}
	const truncated = ids.length > MAX_LABELS;
	ids = ids.slice(0, MAX_LABELS);
	const objects = ids.length
		? await db()
				.select({ id: o.id, objectNumber: o.objectNumber, accessionNumber: o.accessionNumber, title: o.title, hazardous: sql<boolean>`cardinality(${o.hazardIds}) > 0` })
				.from(o)
				.where(and(inArray(o.id, ids), ne(o.status, 'deleted')))
				.orderBy(asc(o.accessionSortKey), asc(o.objectNumber))
		: [];
	const settings = await getSetting('labels');
	const sheets = availableSheets(settings);
	const back = sp.get('back');
	const [links, onSite] = await Promise.all([websiteLinkContext(url.origin), publicNumbers(objects.map((x) => x.objectNumber))]);
	return {
		objects,
		truncated,
		maxLabels: MAX_LABELS,
		sheets,
		settings,
		// Only return to pages inside the staff app.
		back: back && back.startsWith('/admin/') && !back.startsWith('//') ? back : fromFilters ? `/admin/objects${url.search}` : '/admin/objects',
		isAdmin: locals.user.role === 'admin',
		web: { base: links.base, websiteOn: links.websiteOn, siteUrlSet: links.siteUrlSet, notOnSite: objects.filter((x) => !onSite.has(x.objectNumber)).length }
	};
}

export const actions = {
	/** Record that labels were printed, for the change log. */
	printed: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/admin/signin');
		const form = await request.formData();
		const count = Number(form.get('count')) || 0;
		const sheet = String(form.get('sheet') ?? '').slice(0, 40);
		await audit({ userId: locals.user.id, table: 'object', recordId: 'labels', action: 'print', note: `${count} labels on ${sheet}` });
		return { ok: true };
	}
};
