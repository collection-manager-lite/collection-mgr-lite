import { toCsv } from '#lib/csv.ts';
import { todayIn } from '#lib/format.ts';
import { audit } from '#lib/server/audit.ts';
import { exportObjects } from '#lib/server/export.ts';
import { filtersFromUrl } from '#lib/server/object-filters.ts';
import { locationOptions } from '#lib/server/page-data.ts';
import { getSetting } from '#lib/server/settings.ts';
import { redirect } from '@sveltejs/kit';

/** CSV export of the Objects list with the same filters as on screen (all pages). */
export async function GET({ url, locals }) {
	if (!locals.user) redirect(303, '/admin/signin');
	const { base, attention } = filtersFromUrl(url.searchParams, await locationOptions(), locals.user.role === 'admin');
	const { header, rows } = await exportObjects({ ...base, attention });
	await audit({ userId: locals.user.id, table: 'object', recordId: 'export', action: 'export', note: `${rows.length} objects` });
	const day = todayIn((await getSetting('regional')).timeZone);
	return new Response(toCsv(header, rows), {
		headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="objects-${day}.csv"`, 'cache-control': 'no-store' }
	});
}
