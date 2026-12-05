/**
 * Settings, Backups: nightly backup hour and days kept, back up now, upload a backup, ask for a
 * restore (runs at the next restart, see docker/cml-restore) and delete backup files.
 */

import { BackupError, databaseBackup, deleteBackup, lastRestoreResult, listBackups, pendingRestore, requestRestore, saveUpload } from '#lib/server/backups.ts';
import { config } from '#lib/server/env.ts';
import { displaySettings } from '#lib/server/page-data.ts';
import { getSettings, saveSetting } from '#lib/server/settings.ts';
import { fail } from '@sveltejs/kit';

export async function load() {
	const { backups, regional } = await getSettings('backups', 'regional');
	const [files, pending, result, display] = await Promise.all([listBackups(), pendingRestore(), lastRestoreResult(), displaySettings()]);
	return {
		backups,
		timeZone: regional.timeZone,
		display,
		files,
		pending,
		result,
		restoreEnabled: config.restoreEnabled,
		appVersion: config.appVersion
	};
}

const failWith = (e: unknown) => {
	if (e instanceof BackupError) return fail(400, { error: e.message });
	console.error('[backup]', e);
	return fail(500, { error: `Something went wrong: ${(e as Error).message}` });
};

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const hour = Math.round(Number(form.get('hour')));
		const keepDays = Math.round(Number(form.get('keepDays')));
		if (!Number.isFinite(hour) || hour < 0 || hour > 23) return fail(400, { error: 'The hour must be between 0 and 23.' });
		if (!Number.isFinite(keepDays) || keepDays < 1 || keepDays > 365) return fail(400, { error: 'Keep nightly backups for between 1 and 365 days.' });
		await saveSetting('backups', { nightly: form.get('nightly') === 'on', hour, keepDays }, locals.user!.id);
		return { ok: 'Backup settings saved.' };
	},
	now: async ({ locals }) => {
		try {
			const f = await databaseBackup('manual', locals.user!.id);
			return { ok: `Database backed up to ${f.name}.` };
		} catch (e) {
			return failWith(e);
		}
	},
	upload: async ({ request, locals }) => {
		const file = (await request.formData()).get('file');
		if (!(file instanceof File) || file.size === 0) return fail(400, { error: 'Choose a backup file first.' });
		try {
			const f = await saveUpload(file, locals.user!.id);
			return { ok: `Uploaded as ${f.name}. Choose Restore beside it when you are ready.` };
		} catch (e) {
			return failWith(e);
		}
	},
	restore: async ({ request, locals }) => {
		const form = await request.formData();
		const name = String(form.get('name') ?? '');
		if (String(form.get('confirm') ?? '').trim().toUpperCase() !== 'RESTORE') return fail(400, { error: 'Type RESTORE to confirm.' });
		try {
			await requestRestore(name, { id: locals.user!.id, email: locals.user!.email });
			return { restarting: true, ok: 'Restoring. The app restarts now and will be back shortly.' };
		} catch (e) {
			return failWith(e);
		}
	},
	delete: async ({ request, locals }) => {
		const name = String((await request.formData()).get('name') ?? '');
		try {
			await deleteBackup(name, locals.user!.id);
			return { ok: `Deleted ${name}.` };
		} catch (e) {
			return failWith(e);
		}
	}
};
