/**
 * First run setup wizard. Asks for the setup code from the container log, the organisation, the
 * first Admin and the mail server, sends a test email, then saves settings and creates the Admin.
 * Closed once setup is complete (hooks.server.ts).
 */

import { settingDefaults, type EmailSettings } from '@cml/db';
import { initialsFrom } from '#lib/branding.ts';
import { encryptSecret } from '#lib/server/crypto.ts';
import { sendMail, testEmail } from '#lib/server/email.ts';
import { config } from '#lib/server/env.ts';
import { getSetting, saveSetting } from '#lib/server/settings.ts';
import { createUser, countUsers } from '#lib/server/users.ts';
import { isValidEmail, validateNewUser } from '#lib/server/user-rules.ts';
import { fail, redirect } from '@sveltejs/kit';
import { timingSafeEqual } from 'node:crypto';

/**
 * First run setup wizard: organisation name, first Admin, SMTP and a test
 * email. Only reachable while setup is not complete. When SETUP_CODE is set
 * (the Docker image always sets one and prints it in the container log), the
 * wizard asks for it, so a stranger cannot claim a new installation.
 */
export async function load() {
	return { needsCode: !!config.setupCode, emailLogOnly: config.emailDevLog };
}

function readEmail(form: FormData): { settings: EmailSettings; password: string } {
	const security = String(form.get('security') ?? 'starttls');
	return {
		settings: {
			...settingDefaults.email,
			host: String(form.get('host') ?? '').trim(),
			port: Number(form.get('port') ?? 587) || 587,
			security: security === 'ssl' || security === 'none' ? security : 'starttls',
			username: String(form.get('username') ?? '').trim(),
			fromName: String(form.get('fromName') ?? '').trim(),
			fromAddress: String(form.get('fromAddress') ?? '').trim()
		},
		password: String(form.get('password') ?? '')
	};
}

// Wrong setup codes: after Settings, Sign in security's limit the wizard waits a minute
// (security review L4, the Team, 5 December 2026). Kept in memory: setup lasts minutes.
let wrongCodes = 0;
let pausedUntil = 0;

function matches(given: string) {
	const expected = config.setupCode;
	if (!expected) return true;
	const a = Buffer.from(given.trim().toUpperCase());
	const b = Buffer.from(expected.trim().toUpperCase());
	return a.length === b.length && timingSafeEqual(a, b);
}

/** null when the code is right, otherwise the message to show. */
async function checkCode(given: string): Promise<string | null> {
	if (Date.now() < pausedUntil) return 'Too many wrong setup codes. Wait a minute and try again.';
	if (matches(given)) {
		wrongCodes = 0;
		return null;
	}
	const { setupCodeAttempts } = await getSetting('security');
	if (++wrongCodes >= setupCodeAttempts) {
		wrongCodes = 0;
		pausedUntil = Date.now() + 60_000;
		return 'Too many wrong setup codes. Wait a minute and try again.';
	}
	return 'The setup code is not right.';
}

async function stillOpen() {
	const { setupComplete } = await getSetting('system');
	return !setupComplete && (await countUsers()) === 0;
}

export const actions = {
	test: async ({ request }) => {
		if (!(await stillOpen())) redirect(303, '/admin/signin');
		const form = await request.formData();
		const testCodeError = await checkCode(String(form.get('setupCode') ?? ''));
		if (testCodeError) return fail(403, { action: 'test', error: testCodeError });
		const to = String(form.get('email') ?? '').trim();
		const { settings, password } = readEmail(form);
		if (!settings.host || !isValidEmail(settings.fromAddress) || !isValidEmail(to)) {
			return fail(400, { action: 'test', error: 'Fill in the mail server, from address and your email first.' });
		}
		try {
			await sendMail(await testEmail(to), { settings, password });
			return { action: 'test', testOk: true, message: `Test email sent to ${to}. Check it arrived, then finish.` };
		} catch (err) {
			return fail(400, { action: 'test', error: `The test email could not be sent: ${(err as Error).message}` });
		}
	},

	finish: async ({ request }) => {
		if (!(await stillOpen())) redirect(303, '/admin/signin');
		const form = await request.formData();
		const finishCodeError = await checkCode(String(form.get('setupCode') ?? ''));
		if (finishCodeError) return fail(403, { action: 'finish', error: finishCodeError });
		const orgName = String(form.get('orgName') ?? '').trim();
		const admin = {
			firstName: String(form.get('firstName') ?? ''),
			lastName: String(form.get('lastName') ?? ''),
			email: String(form.get('email') ?? ''),
			role: 'admin'
		};
		const errors = validateNewUser(admin);
		if (!orgName) errors.orgName = 'Enter your organisation name.';
		const { settings, password } = readEmail(form);
		const skipEmail = form.get('skipEmail') === 'on';
		const tested = form.get('testOk') === '1';
		// In log only mode (EMAIL_DEV_LOG=1) emails go to the container log, so no mail server is needed.
		const logOnly = config.emailDevLog && !settings.host;
		if (!skipEmail && !tested && !logOnly) errors.email = 'Send a test email first, or tick the box to finish without email.';
		if (Object.keys(errors).length) {
			return fail(400, { action: 'finish', error: Object.values(errors).join(' ') });
		}

		await saveSetting('branding', { orgName, initials: initialsFrom(orgName) }, null);
		if (settings.host) {
			await saveSetting(
				'email',
				{
					...settings,
					passwordEncrypted: password ? encryptSecret(password, config.encryptionKey) : null,
					lastTestAt: tested ? new Date().toISOString() : null,
					lastTestOk: tested ? true : null
				},
				null
			);
		}
		const user = await createUser(
			{ firstName: admin.firstName, lastName: admin.lastName, email: admin.email, role: 'admin' },
			null
		);
		await saveSetting('system', { setupComplete: true, setupCompletedAt: new Date().toISOString() }, user.id);
		redirect(303, `/admin/signin?email=${encodeURIComponent(user.email)}&welcome=1`);
	}
};
