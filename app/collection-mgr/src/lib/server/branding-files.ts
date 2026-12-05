/**
 * Logo files for Settings, Branding. Logos live on the media volume under a content hash name,
 * never in the database (ADR 0008).
 */

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { config } from './env';

/** Logos are stored as files on the media volume, never in the database. */
export const LOGO_TYPES: Record<string, string> = {
	'image/png': 'png',
	'image/svg+xml': 'svg',
	'image/jpeg': 'jpg',
	'image/webp': 'webp'
};
export const LOGO_MAX_BYTES = 1024 * 1024;

/** Check and save an uploaded logo, returning its path relative to the media folder. */
export async function saveLogo(file: File, mode: 'light' | 'dark'): Promise<string> {
	const ext = LOGO_TYPES[file.type];
	if (!ext) throw new Error('Upload an SVG, PNG, JPEG or WebP image.');
	if (file.size > LOGO_MAX_BYTES) throw new Error('The logo must be smaller than 1 MB.');
	const bytes = Buffer.from(await file.arrayBuffer());
	if (ext === 'svg' && /<script|on\w+\s*=|javascript:/i.test(bytes.toString('utf8')))
		throw new Error('This SVG contains scripts, which are not allowed. Export it again without them.');
	const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
	const rel = join('branding', `logo-${mode}-${hash}.${ext}`);
	await mkdir(join(config.mediaDir, 'branding'), { recursive: true });
	await writeFile(join(config.mediaDir, rel), bytes);
	return rel;
}

/** Read a stored logo and its content type. Paths with `..` are refused. */
export async function readLogo(rel: string) {
	if (rel.includes('..')) throw new Error('Bad path');
	const ext = rel.split('.').pop() ?? '';
	const type = Object.entries(LOGO_TYPES).find(([, e]) => e === ext)?.[0] ?? 'application/octet-stream';
	return { bytes: await readFile(join(config.mediaDir, rel)), type };
}
