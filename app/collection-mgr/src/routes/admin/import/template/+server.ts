/**
 * Downloads the CSV import template with the current column headings.
 */

import { toCsv } from '#lib/csv.ts';
import { templateCsv } from '#lib/server/import.ts';
import { redirect } from '@sveltejs/kit';

/** CSV template: every field the import understands, plus one example row. */
export async function GET({ locals }) {
	if (!locals.user) redirect(303, '/admin/signin');
	const { header, example } = await templateCsv(locals.user.id);
	return new Response(toCsv(header, [example]), {
		headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="collection-import-template.csv"' }
	});
}
