/**
 * Health check for Docker and monitoring: answers ok when the database responds.
 */

import { db } from '#lib/server/db.ts';
import { json } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';

/** Health check for Docker and monitoring. */
export async function GET() {
	try {
		await db().execute(sql`select 1`);
		return json({ status: 'ok' });
	} catch {
		return json({ status: 'error', database: 'unreachable' }, { status: 503 });
	}
}
