/**
 * Demo mode locks (ADR 0016): which staff pages a public demo server refuses.
 */
import { describe, expect, it } from 'vitest';
import { demoBlocks } from '../src/lib/server/demo.ts';

describe('demoBlocks', () => {
	it.each(['/admin/settings/backups', '/admin/settings/backups/download/backup-2026-12-07.zip', '/admin/settings/backups/file'])(
		'closes backups even to look at: %s',
		(path) => {
			expect(demoBlocks(path, 'GET')).toMatch(/switched off/);
			expect(demoBlocks(path, 'POST')).toMatch(/switched off/);
		}
	);

	it.each(['/admin/settings/email', '/admin/settings/users', '/admin/settings/security'])('lets %s be read but not changed', (path) => {
		expect(demoBlocks(path, 'GET')).toBeNull();
		expect(demoBlocks(path, 'POST')).toMatch(/cannot be changed/);
		expect(demoBlocks(`${path}/anything`, 'POST')).toMatch(/cannot be changed/);
	});

	it.each(['/admin', '/admin/objects', '/admin/settings/branding', '/admin/settings/emailer', '/admin/settings/users-extra', '/admin/profile'])(
		'leaves other pages alone: %s',
		(path) => {
			expect(demoBlocks(path, 'POST')).toBeNull();
		}
	);
});
