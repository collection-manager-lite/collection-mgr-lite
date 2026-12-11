/**
 * One eHive import (Admins only): map the report's columns and locations, choose the options,
 * check the dry run, import, undo, and add images from a zip once imported.
 * The import itself runs through the JSON import (src/lib/server/import-ehive.ts).
 */

import { cancelBatch, getBatch, ImportRuleError, startImport, undoImport } from '#lib/server/import.ts';
import { ehiveConfig, ehiveDryRun, ehiveMappingView, saveEhiveMapping, startEhiveImages, undoEhiveImages } from '#lib/server/import-ehive.ts';
import { jsonBatchObjects, type UndoRecord } from '#lib/server/import-json.ts';
import { displaySettings } from '#lib/server/page-data.ts';
import type { EhiveOptions } from '#lib/ehive.ts';
import { error, fail, redirect } from '@sveltejs/kit';

async function ehiveBatch(id: string) {
	const batch = await getBatch(Number(id));
	if (!batch || batch.mode !== 'ehive') error(404, 'Import not found.');
	return batch;
}

export async function load({ params, locals }) {
	if (locals.user?.role !== 'admin') error(403, 'Only Admins can import from eHive.');
	const batch = await ehiveBatch(params.id);
	const checked = batch.status === 'checked';
	const done = batch.status === 'imported' || batch.status === 'undone';
	const [display, view, check, objects] = await Promise.all([
		displaySettings(),
		checked ? ehiveMappingView(batch) : Promise.resolve(null),
		checked ? ehiveDryRun(batch) : Promise.resolve(null),
		done ? jsonBatchObjects(batch.undo as UndoRecord | null) : Promise.resolve([])
	]);
	const cfg = ehiveConfig(batch);
	const { rows: _rows, undo: _undo, mapping: _mapping, ...rest } = batch;
	return { batch: rest, view, check, objects, images: cfg.images ?? null, saved: cfg.saved, display };
}

async function run(fn: () => Promise<string>) {
	try {
		return { ok: await fn() };
	} catch (e) {
		if (e instanceof ImportRuleError) return fail(400, { error: e.message });
		throw e;
	}
}

export const actions = {
	save: async ({ request, params, locals }) => {
		if (locals.user?.role !== 'admin') error(403, 'Only Admins can import from eHive.');
		const batch = await ehiveBatch(params.id);
		const view = await ehiveMappingView(batch);
		const form = await request.formData();
		const columns: Record<string, string> = {};
		view.columns.forEach((c, i) => {
			const v = form.get(`col:${i}`);
			if (v !== null) columns[c.header] = String(v);
		});
		const locations: Record<string, string> = {};
		view.locationValues.forEach((l, i) => {
			const v = form.get(`loc:${i}`);
			if (v !== null) locations[l.value] = String(v);
		});
		const options = {
			delimiter: String(form.get('delimiter') ?? 'pipe'),
			visibility: String(form.get('visibility') ?? 'match'),
			restrictedReason: String(form.get('restrictedReason') ?? ''),
			deaccessioned: String(form.get('deaccessioned') ?? 'skip'),
			rerun: String(form.get('rerun') ?? 'ehive')
		} as Partial<EhiveOptions>;
		return run(async () => {
			const created = await saveEhiveMapping(batch.id, { columns, locations, options }, locals.user!.id);
			return created.length ? `Saved and checked. New user fields: ${created.join(', ')}.` : 'Saved and checked.';
		});
	},
	import: async ({ params, locals }) => {
		if (locals.user?.role !== 'admin') error(403, 'Only Admins can import from eHive.');
		const batch = await ehiveBatch(params.id);
		return run(async () => (await startImport(batch.id, locals.user!.id), 'Importing. This page updates when it is done.'));
	},
	undo: async ({ params, locals }) => {
		if (locals.user?.role !== 'admin') error(403, 'Only Admins can import from eHive.');
		const batch = await ehiveBatch(params.id);
		return run(async () => `Import undone: ${await undoImport(batch.id, locals.user!.id)} objects put back.`);
	},
	cancel: async ({ params, locals }) => {
		if (locals.user?.role !== 'admin') error(403, 'Only Admins can import from eHive.');
		const batch = await ehiveBatch(params.id);
		const r = await run(async () => (await cancelBatch(batch.id, locals.user!.id), 'Cancelled.'));
		if ('ok' in r) redirect(303, '/admin/import/ehive');
		return r;
	},
	images: async ({ request, params, locals }) => {
		if (locals.user?.role !== 'admin') error(403, 'Only Admins can import from eHive.');
		const batch = await ehiveBatch(params.id);
		const form = await request.formData();
		return run(async () => (await startEhiveImages(batch.id, form.get('zip') as File, locals.user!.id), 'Adding images. This page updates when they are done.'));
	},
	undoImages: async ({ params, locals }) => {
		if (locals.user?.role !== 'admin') error(403, 'Only Admins can import from eHive.');
		const batch = await ehiveBatch(params.id);
		return run(async () => `${await undoEhiveImages(batch.id, locals.user!.id)} images taken off.`);
	}
};
