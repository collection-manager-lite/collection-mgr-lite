/**
 * Settings, Email: SMTP details (password encrypted at rest and never shown again) and Send test email.
 */

import type { EmailSettings } from '@cml/db';
import { encryptSecret } from '#lib/server/crypto.ts';
import { sendMail, testEmail } from '#lib/server/email.ts';
import { config } from '#lib/server/env.ts';
import { getSetting, saveSetting } from '#lib/server/settings.ts';
import { isValidEmail } from '#lib/server/user-rules.ts';
import { fail } from '@sveltejs/kit';

export async function load({ locals }) {
	const [e, regional] = await Promise.all([getSetting('email'), getSetting('regional')]);
	const { passwordEncrypted, ...safe } = e;
	return {
		email: { ...safe, hasPassword: !!passwordEncrypted },
		testTo: locals.user!.email,
		timeZone: regional.timeZone,
		dateFormat: regional.dateFormat,
		emailLogOnly: config.emailDevLog
	};
}

function read(form: FormData, current: EmailSettings) {
	const security = String(form.get('security') ?? 'starttls');
	const settings: EmailSettings = {
		...current,
		host: String(form.get('host') ?? '').trim(),
		port: Number(form.get('port') ?? 587) || 587,
		security: security === 'ssl' || security === 'none' ? security : 'starttls',
		username: String(form.get('username') ?? '').trim(),
		fromName: String(form.get('fromName') ?? '').trim(),
		fromAddress: String(form.get('fromAddress') ?? '').trim()
	};
	const password = String(form.get('password') ?? '');
	return { settings, password: password || undefined };
}

function validate(s: EmailSettings) {
	if (!s.host) return 'Enter the mail server.';
	if (!isValidEmail(s.fromAddress)) return 'Enter a valid from address.';
	if (s.port < 1 || s.port > 65535) return 'Enter a port between 1 and 65535.';
	return null;
}

export const actions = {
	save: async ({ request, locals }) => {
		const current = await getSetting('email');
		const { settings, password } = read(await request.formData(), current);
		const problem = validate(settings);
		if (problem) return fail(400, { error: problem });
		await saveSetting(
			'email',
			{
				...settings,
				passwordEncrypted: password ? encryptSecret(password, config.encryptionKey) : current.passwordEncrypted
			},
			locals.user!.id
		);
		return { ok: 'Email settings saved. Send a test to make sure they work.' };
	},

	test: async ({ request, locals }) => {
		const form = await request.formData();
		const current = await getSetting('email');
		const { settings, password } = read(form, current);
		const to = String(form.get('testTo') ?? '').trim();
		const problem = validate(settings) ?? (isValidEmail(to) ? null : 'Enter an address to send the test to.');
		if (problem) return fail(400, { error: problem });
		const at = new Date().toISOString();
		try {
			// Tests what is on screen, including an unsaved new password.
			await sendMail(await testEmail(to), { settings, password });
			await saveSetting('email', { lastTestAt: at, lastTestOk: true, lastTestError: null }, locals.user!.id, { audit: false });
			return { ok: `Test email sent to ${to}.` };
		} catch (err) {
			const msg = (err as Error).message;
			await saveSetting('email', { lastTestAt: at, lastTestOk: false, lastTestError: msg }, locals.user!.id, { audit: false });
			return fail(400, { error: `The test email could not be sent: ${msg}` });
		}
	}
};
