/**
 * Lockout recovery, used only by the `cml-recover` command inside the
 * container. Caddy never forwards /internal, the Node server listens on
 * localhost only, and the request must carry the INTERNAL_TOKEN secret.
 */

import { audit } from '#lib/server/audit.ts';
import { auth, OTP_MINUTES } from '#lib/server/auth.ts';
import { db, schema } from '#lib/server/db.ts';
import { config } from '#lib/server/env.ts';
import { getUserByEmail } from '#lib/server/users.ts';
import { json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { timingSafeEqual } from 'node:crypto';

function tokenOk(given: string | null) {
	const expected = config.internalToken;
	if (!expected || !given) return false;
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST({ request }) {
	if (!tokenOk(request.headers.get('x-internal-token'))) return json({ error: 'Not found' }, { status: 404 });
	const body = (await request.json().catch(() => ({}))) as { email?: string; makeAdmin?: boolean };
	const email = String(body.email ?? '').trim().toLowerCase();
	const user = email ? await getUserByEmail(email) : null;
	if (!user) {
		const admins = await db()
			.select({ email: schema.user.email, active: schema.user.active })
			.from(schema.user)
			.where(eq(schema.user.role, 'admin'));
		return json({ error: `No user with the email "${email}".`, admins }, { status: 400 });
	}
	if (body.makeAdmin && (user.role !== 'admin' || !user.active)) {
		await db().update(schema.user).set({ role: 'admin', active: true }).where(eq(schema.user.id, user.id));
		await audit({
			userId: null,
			table: 'user',
			recordId: user.id,
			action: 'update',
			changes: { role: { before: user.role, after: 'admin' }, active: { before: user.active, after: true } },
			note: 'Recovery command'
		});
	} else if (!user.active) {
		return json({ error: `${email} is inactive. Run again with --make-admin to reactivate it as an Admin.` }, { status: 400 });
	}
	const code = await auth().api.createVerificationOTP({ body: { email, type: 'sign-in' } });
	await audit({ userId: null, table: 'user', recordId: user.id, action: 'recovery-code', note: 'One time sign in code printed by the recovery command' });
	return json({ email, code, minutes: OTP_MINUTES });
}
