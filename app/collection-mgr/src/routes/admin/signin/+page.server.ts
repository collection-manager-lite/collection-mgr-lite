import { auth, findActiveUserByEmail, OTP_MINUTES } from '#lib/server/auth.ts';
import { isValidEmail } from '#lib/server/user-rules.ts';
import { fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';

function safeNext(next: string | null) {
	return next && next.startsWith('/admin') && !next.startsWith('//') ? next : '/admin';
}

export function load({ url }) {
	return {
		next: safeNext(url.searchParams.get('next')),
		minutes: OTP_MINUTES,
		email: url.searchParams.get('email') ?? '',
		welcome: url.searchParams.get('welcome') === '1',
		step: url.searchParams.get('step') === 'code' ? ('code' as const) : ('email' as const)
	};
}

export const actions = {
	send: async ({ request }) => {
		const form = await request.formData();
		const email = String(form.get('email') ?? '').trim().toLowerCase();
		if (!isValidEmail(email)) return fail(400, { step: 'email' as const, email, error: 'Enter a valid email address.' });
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
		try {
			await auth().api.signInEmailOTP({ body: { email, otp }, headers: request.headers });
		} catch (err) {
			const tooMany = err instanceof APIError && err.status === 'TOO_MANY_REQUESTS';
			return fail(400, {
				step: 'code' as const,
				email,
				error: tooMany
					? 'Too many attempts. Wait a minute, then ask for a new code.'
					: 'That code is not right or has expired. Check the email or ask for a new code.'
			});
		}
		redirect(303, safeNext(url.searchParams.get('next')));
	}
};
