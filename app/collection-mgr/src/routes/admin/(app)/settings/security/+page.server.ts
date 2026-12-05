/**
 * Settings, Sign in security: code request limits and wrong code pauses, and lifting a pause
 * (added after the security review, the Team, 5 December 2026).
 */

import { lockedEmails, unlockEmail } from '#lib/server/sign-in-limits.ts';
import { displaySettings } from '#lib/server/page-data.ts';
import { getSetting, saveSetting } from '#lib/server/settings.ts';
import { fail } from '@sveltejs/kit';

export async function load() {
	const [security, locked, display] = await Promise.all([getSetting('security'), lockedEmails(), displaySettings()]);
	return { security, locked: locked.map((l) => ({ email: l.email, lockedUntil: l.lockedUntil.toISOString() })), display };
}

const FIELDS = [
	{ key: 'codesPerEmail', label: 'Codes for one email', min: 1, max: 100 },
	{ key: 'codesPerAddress', label: 'Codes for one device address', min: 1, max: 1000 },
	{ key: 'windowMinutes', label: 'Counting period', min: 1, max: 1440 },
	{ key: 'wrongCodesBeforeLock', label: 'Wrong codes before a pause', min: 3, max: 100 },
	{ key: 'lockMinutes', label: 'Pause length', min: 1, max: 1440 },
	{ key: 'setupCodeAttempts', label: 'Wrong setup codes before a pause', min: 3, max: 100 }
] as const;

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const values: Record<string, number> = {};
		for (const f of FIELDS) {
			const v = Math.round(Number(form.get(f.key)));
			if (!Number.isFinite(v) || v < f.min || v > f.max) return fail(400, { error: `${f.label} must be between ${f.min} and ${f.max}.` });
			values[f.key] = v;
		}
		await saveSetting('security', values, locals.user!.id);
		return { ok: 'Sign in security saved.' };
	},
	unlock: async ({ request, locals }) => {
		const email = String((await request.formData()).get('email') ?? '').trim().toLowerCase();
		if (!email) return fail(400, { error: 'No email address given.' });
		await unlockEmail(email, locals.user!.id);
		return { ok: `${email} can sign in again.` };
	}
};
