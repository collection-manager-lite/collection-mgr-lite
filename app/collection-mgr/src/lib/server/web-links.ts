/**
 * Website addresses for QR codes on labels.
 */

import { config } from './env';
import { db } from './db';
import { getSettings } from './settings';
import { sql } from 'drizzle-orm';

/**
 * What staff need to know about website links for QR codes: the base address
 * and whether the website is switched on.
 */
export async function websiteLinkContext(requestOrigin: string) {
	const { website, features } = await getSettings('website', 'features');
	const base = (website.siteUrl || config.origin || requestOrigin).replace(/\/+$/, '');
	return { base, websiteOn: features.publicWebsite, siteUrlSet: !!website.siteUrl };
}

/** Which of these object numbers pass the website rule now (Accessioned, Public, whole assembly Public). */
export async function publicNumbers(numbers: string[]): Promise<Set<string>> {
	if (numbers.length === 0) return new Set();
	const rows = (await db().execute(
		sql`SELECT object_number FROM public_object WHERE object_number IN (${sql.join(numbers.map((n) => sql`${n}`), sql`, `)})`
	)) as unknown as { object_number: string }[];
	return new Set(rows.map((r) => r.object_number));
}
