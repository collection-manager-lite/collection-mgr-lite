/**
 * Sign in with an emailed code (ADR 0005). Action `send` emails a code to an active user, within
 * the limits in Settings, Sign in security; `verify` checks the code and starts the session.
 * Unknown emails get the same answer as known ones, so the form does not reveal who has an account.
 * On a demo server (demo.ts, ADR 0016), action `demo` signs a visitor in as the shared demo account.
 */

import { auth, findActiveUserByEmail, OTP_MINUTES } from '#lib/server/auth.ts';
import { isValidEmail } from '#lib/server/user-rules.ts';
import { fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { config } from '#lib/server/env.ts';
import { demoEnabled } from '#lib/server/demo.ts';
import { allowCodeRequest, lockedFor, recordSignIn, recordWrongCode } from '#lib/server/sign-in-limits.ts';

function clientAddress(getClientAddress: () => string) {
	try {
		return getClientAddress();
	} catch {
		return 'unknown';
	}
}

const waitText = (minutes: number) => `${minutes} minute${minutes === 1 ? '' : 's'}`;

function safeNext(next: string | null) {
	return next && next.startsWith('/admin') && !next.startsWith('//') ? next : '/admin';
}

export function load({ url }) {
	return {
		next: safeNext(url.searchParams.get('next')),
		minutes: OTP_MINUTES,
		email: url.searchParams.get('email') ?? '',
		welcome: url.searchParams.get('welcome') === '1',
		step: url.searchParams.get('step') === 'code' ? ('code' as const) : ('email' as const),
		demo: demoEnabled()
	};
}

export const actions = {
	demo: async ({ request, url, getClientAddress }) => {
		if (!demoEnabled()) return fail(404, { step: 'email' as const, email: '', error: 'This is not a demo server.' });
		const email = config.demoUserEmail;
		// The same per address limits as asking for a code, so one visitor cannot flood the sessions table.
		const limit = await allowCodeRequest(`demo:${clientAddress(getClientAddress)}`, clientAddress(getClientAddress));
		if (!limit.ok) return fail(429, { step: 'email' as const, email: '', error: `Too many demo sign ins. Wait ${waitText(limit.minutes)} and try again.` });
		if (!(await findActiveUserByEmail(email))) {
			console.error('[demo] DEMO_USER_EMAIL is not an active user:', email);
			return fail(503, { step: 'email' as const, email: '', error: 'The demo account is not set up yet. Try again later.' });
		}
		// Issue a code on the server and use it at once: nothing is emailed and the visitor never sees it.
		const otp = await auth().api.createVerificationOTP({ body: { email, type: 'sign-in' } });
		await auth().api.signInEmailOTP({ body: { email, otp }, headers: request.headers });
		redirect(303, safeNext(url.searchParams.get('next')));
	},

	send: async ({ request, getClientAddress }) => {
		const form = await request.formData();
		const email = String(form.get('email') ?? '').trim().toLowerCase();
		if (!isValidEmail(email)) return fail(400, { step: 'email' as const, email, error: 'Enter a valid email address.' });
		// Limits first, for every address typed, so they say nothing about who has an account.
		const limit = await allowCodeRequest(email, clientAddress(getClientAddress));
		if (!limit.ok) {
			return fail(429, {
				step: 'email' as const,
				email,
				error:
					limit.reason === 'locked'
						? `Signing in with this email is paused after too many wrong codes. Try again in ${waitText(limit.minutes)}, or ask an Admin.`
						: `Too many codes requested. Wait ${waitText(limit.minutes)} and try again.`
			});
		}
		// Only send to active users. The reply is the same either way, so the
		// form does not reveal who has an account.
		if (await findActiveUserByEmail(email)) {
			try {
				await auth().api.sendVerificationOTP({ body: { email, type: 'sign-in' }, headers: request.headers });
			} catch (err) {
				if (err instanceof APIError && err.status === 'TOO_MANY_REQUESTS') {
					return fail(429, { step: 'email' as const, email, error: 'Too many codes requested. Wait a minute and try again.' });
				}
				console.error('[signin] send failed', err);
			}
		}
		return { step: 'code' as const, email };
	},

	verify: async ({ request, url }) => {
		const form = await request.formData();
		const email = String(form.get('email') ?? '').trim().toLowerCase();
		const otp = String(form.get('code') ?? '').replace(/\s/g, '');
		if (!/^\d{6}$/.test(otp)) return fail(400, { step: 'code' as const, email, error: 'Enter the 6 digit code from the email.' });
		const locked = await lockedFor(email);
		if (locked) {
			return fail(429, { step: 'code' as const, email, error: `Signing in with this email is paused after too many wrong codes. Try again in ${waitText(locked)}, or ask an Admin.` });
		}
		try {
			await auth().api.signInEmailOTP({ body: { email, otp }, headers: request.headers });
		} catch (err) {
			const tooMany = err instanceof APIError && err.status === 'TOO_MANY_REQUESTS';
			const nowLocked = await recordWrongCode(email);
			return fail(400, {
				step: 'code' as const,
				email,
				error: nowLocked
					? `That code is not right. Signing in with this email is now paused for ${waitText(nowLocked)}.`
					: tooMany
						? 'Too many attempts. Wait a minute, then ask for a new code.'
						: 'That code is not right or has expired. Check the email or ask for a new code.'
			});
		}
		await recordSignIn(email);
		redirect(303, safeNext(url.searchParams.get('next')));
	}
};
