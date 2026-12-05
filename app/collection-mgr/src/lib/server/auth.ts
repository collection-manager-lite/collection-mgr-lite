/**
 * Sign in with Better Auth, using emailed one time codes only (ADR 0005).
 *
 * Logic: Better Auth keeps users, sessions and codes in PostgreSQL through the Drizzle adapter.
 * Only active users that an Admin has added can get a code; there is no self registration and
 * no password. The instance is created on first use so building the app needs no database.
 * The library's web endpoints are closed in hooks.server.ts (see auth-paths.ts); pages call
 * `auth().api` on the server instead. Rate limits live in sign-in-limits.ts.
 */

import { getRequestEvent } from '$app/server';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { emailOTP } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';
import { db, schema } from './db';
import { sendMail, signInCodeEmail } from './email';
import { config } from './env';

export const OTP_MINUTES = 10;

export interface SessionUser {
	id: string;
	email: string;
	name: string;
	firstName: string;
	lastName: string;
	role: 'admin' | 'user' | 'staff';
	/** Roster: may add, change and cancel entries and read all roster messages (Admins always may; see canManageRoster in #lib/roster.ts). */
	canManageRoster: boolean;
	active: boolean;
	/** Profile picture path on the media volume, or null for initials. */
	image: string | null;
	jobRole: string | null;
}

/** An active user with this email, or null. Inactive and unknown emails get no code. */
async function findActiveUserByEmail(email: string) {
	const rows = await db()
		.select()
		.from(schema.user)
		.where(eq(schema.user.email, email.trim().toLowerCase()));
	const u = rows[0];
	return u && u.active ? u : null;
}

function createAuth() {
	return betterAuth({
		appName: 'Collection Manager Lite',
		secret: config.authSecret,
		baseURL: config.origin,
		basePath: '/api/auth',
		trustedOrigins: config.origin ? [config.origin] : undefined,
		database: drizzleAdapter(db(), {
			provider: 'pg',
			schema: {
				user: schema.user,
				session: schema.session,
				account: schema.account,
				verification: schema.verification
			}
		}),
		// Passwordless only: emailed one time codes. No passwords, no social sign in.
		emailAndPassword: { enabled: false },
		user: {
			additionalFields: {
				firstName: { type: 'string', required: true, input: false },
				lastName: { type: 'string', required: true, input: false },
				role: { type: 'string', required: true, defaultValue: 'user', input: false },
				active: { type: 'boolean', required: true, defaultValue: true, input: false },
				canManageRoster: { type: 'boolean', required: false, defaultValue: false, input: false },
				jobRole: { type: 'string', required: false, input: false }
			}
		},
		session: {
			expiresIn: 60 * 60 * 24 * 14, // two weeks
			updateAge: 60 * 60 * 24
		},
		rateLimit: { enabled: true, window: 60, max: 60 },
		databaseHooks: {
			session: {
				create: {
					// Inactive users can never get a session, whatever route they come by.
					before: async (session) => {
						const rows = await db().select().from(schema.user).where(eq(schema.user.id, session.userId));
						if (!rows[0]?.active) return false;
						return { data: session };
					},
					after: async (session) => {
						await db()
							.update(schema.user)
							.set({ lastSignInAt: new Date() })
							.where(eq(schema.user.id, session.userId));
					}
				}
			}
		},
		plugins: [
			emailOTP({
				disableSignUp: true, // only people an Admin has added can sign in
				otpLength: 6,
				expiresIn: OTP_MINUTES * 60,
				allowedAttempts: 5,
				storeOTP: 'hashed',
				async sendVerificationOTP({ email, otp, type }) {
					if (type !== 'sign-in') return;
					// Say nothing to unknown or inactive addresses.
					if (!(await findActiveUserByEmail(email))) return;
					// Sent without waiting, so a real address answers as fast as an unknown one
					// (security review L2, the Team, 5 December 2026).
					void signInCodeEmail(email, otp, OTP_MINUTES)
						.then((msg) => sendMail(msg))
						.catch((err) => console.error('[auth] could not send sign in code:', (err as Error).message));
				},
				rateLimit: { window: 60, max: 5 }
			}),
			sveltekitCookies(getRequestEvent)
		]
	});
}

type Auth = ReturnType<typeof createAuth>;
let instance: Auth | null = null;

/** Better Auth instance, created on first use so builds do not need a database. */
export function auth(): Auth {
	if (!instance) instance = createAuth();
	return instance;
}

export { findActiveUserByEmail };
