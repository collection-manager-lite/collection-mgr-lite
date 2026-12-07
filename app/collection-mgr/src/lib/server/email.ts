/**
 * Email through the SMTP settings in Settings, Email (nodemailer). Builds the sign in code,
 * invitation and test emails. Demo mode sends nothing (demo.ts). In development, emails can be printed to the console when no mail
 * server is set up (EMAIL_DEV_LOG).
 */

import type { EmailSettings } from '@cml/db';
import nodemailer from 'nodemailer';
import { decryptSecret } from './crypto';
import { config } from './env';
import { getSetting } from './settings';

export interface Message {
	to: string;
	subject: string;
	text: string;
	html?: string;
}

/** Thrown when an email is needed but no mail server is set up yet. */
export class EmailNotConfiguredError extends Error {
	constructor() {
		super('Email is not set up yet. An Admin can add mail server details in Settings, Email.');
	}
}

/** SMTP password supplied in plain text (setup wizard, test before save) or stored encrypted. */
export function transportFor(s: EmailSettings, plainPassword?: string) {
	let pass: string | undefined = plainPassword;
	if (pass === undefined && s.passwordEncrypted) {
		try {
			pass = decryptSecret(s.passwordEncrypted, config.encryptionKey);
		} catch {
			// Saved with another key, for example after restoring a backup onto a new server.
			throw new Error('The saved mail server password cannot be read on this server (for example after restoring a backup onto a new server). An Admin needs to enter it again in Settings, Email.');
		}
	}
	return nodemailer.createTransport({
		host: s.host,
		port: s.port,
		secure: s.security === 'ssl',
		requireTLS: s.security === 'starttls',
		ignoreTLS: s.security === 'none',
		auth: s.username ? { user: s.username, pass: pass ?? '' } : undefined,
		connectionTimeout: 15_000,
		greetingTimeout: 15_000,
		socketTimeout: 20_000
	});
}

function fromHeader(s: EmailSettings, orgName: string) {
	const name = (s.fromName || orgName).replace(/"/g, '');
	return `"${name}" <${s.fromAddress}>`;
}

/** Send with the saved settings, or explicit settings when testing. */
export async function sendMail(msg: Message, override?: { settings: EmailSettings; password?: string }) {
	// A public demo server must never be a way to send email to anyone (ADR 0016). The subject is
	// not logged, because a sign in code's subject holds the code.
	if (config.demoMode) {
		console.log('[demo] an email was not sent, because this is a demo server');
		return;
	}
	const s = override?.settings ?? (await getSetting('email'));
	const { orgName } = await getSetting('branding');
	if (!s.host || !s.fromAddress) {
		if (config.emailDevLog) {
			console.log(`\n[email:dev] To: ${msg.to}\n[email:dev] Subject: ${msg.subject}\n${msg.text}\n`);
			return;
		}
		throw new EmailNotConfiguredError();
	}
	const transport = transportFor(s, override?.password);
	await transport.sendMail({ from: fromHeader(s, orgName), to: msg.to, subject: msg.subject, text: msg.text, html: msg.html });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function layout(orgName: string, body: string) {
	return `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#171717;line-height:1.5;padding:24px">
<p style="font-weight:600;font-size:16px;margin:0 0 16px">${esc(orgName)}</p>${body}
<p style="color:#71717a;font-size:12px;margin-top:32px">Sent by Collection Manager Lite.</p></body></html>`;
}

/** The email that carries a sign in code. */
export async function signInCodeEmail(to: string, code: string, minutes: number) {
	const { orgName } = await getSetting('branding');
	return {
		to,
		subject: `${code} is your sign in code for ${orgName}`,
		text: `Your sign in code is ${code}\n\nIt works once and expires in ${minutes} minutes. If you did not try to sign in, you can ignore this email.`,
		html: layout(
			orgName,
			`<p>Your sign in code is</p><p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:8px 0">${esc(code)}</p>
<p>It works once and expires in ${minutes} minutes. If you did not try to sign in, you can ignore this email.</p>`
		)
	};
}

/** The email that invites a new person to sign in. */
export async function invitationEmail(to: string, firstName: string, invitedBy: string, signInUrl: string) {
	const { orgName } = await getSetting('branding');
	return {
		to,
		subject: `You have been added to ${orgName} Collection Manager`,
		text: `Hello ${firstName},\n\n${invitedBy} has added you to the ${orgName} collection manager.\n\nTo sign in, go to ${signInUrl} and enter this email address. We will email you a one time code. There is no password to remember.`,
		html: layout(
			orgName,
			`<p>Hello ${esc(firstName)},</p><p>${esc(invitedBy)} has added you to the ${esc(orgName)} collection manager.</p>
<p><a href="${esc(signInUrl)}" style="display:inline-block;background:#1D6A85;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Sign in</a></p>
<p>Enter this email address and we will email you a one time code. There is no password to remember.</p>`
		)
	};
}

/** The email sent by Send test email in setup and Settings, Email. */
export async function testEmail(to: string) {
	const { orgName } = await getSetting('branding');
	return {
		to,
		subject: `Test email from ${orgName} Collection Manager`,
		text: `This is a test. If you can read it, email is working and staff can receive sign in codes.`,
		html: layout(orgName, `<p>This is a test. If you can read it, email is working and staff can receive sign in codes.</p>`)
	};
}
