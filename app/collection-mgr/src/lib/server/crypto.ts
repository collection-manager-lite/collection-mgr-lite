/**
 * Encryption for secrets kept in settings (the SMTP password), so a database dump alone does
 * not reveal them.
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * AES-256-GCM encryption for secrets kept in settings (the SMTP password).
 * The key comes from SETTINGS_ENCRYPTION_KEY; any string works, it is hashed
 * to 32 bytes. Output format: v1.<iv>.<tag>.<ciphertext> (base64url parts).
 */
function keyFrom(secret: string) {
	return createHash('sha256').update(secret).digest();
}

/** Encrypt a secret with AES-256-GCM. The result is `v1.<iv>.<tag>.<ciphertext>`. */
export function encryptSecret(plain: string, secret: string): string {
	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', keyFrom(secret), iv);
	const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
	const tag = cipher.getAuthTag();
	return ['v1', iv.toString('base64url'), tag.toString('base64url'), enc.toString('base64url')].join('.');
}

/** Decrypt a value made by encryptSecret. Throws when the key is wrong or the value was changed. */
export function decryptSecret(payload: string, secret: string): string {
	const [v, iv, tag, enc] = payload.split('.');
	if (v !== 'v1' || !iv || !tag || enc === undefined) throw new Error('Unrecognised secret format');
	const decipher = createDecipheriv('aes-256-gcm', keyFrom(secret), Buffer.from(iv, 'base64url'));
	decipher.setAuthTag(Buffer.from(tag, 'base64url'));
	return Buffer.concat([decipher.update(Buffer.from(enc, 'base64url')), decipher.final()]).toString('utf8');
}
