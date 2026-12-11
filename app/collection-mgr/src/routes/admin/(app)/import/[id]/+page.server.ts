/**
 * One import batch (CSV, JSON or stories): the dry run result, column mapping, and actions to
 * run, undo or cancel it. Runs happen in the background job queue.
 */

import { batchObjects, cancelBatch, dryRun, getBatch, ImportRuleError, jsonDryRun, saveMapping, startImport, storiesDryRun, undoImport } from '#lib/server/import.ts';
import { storiesBatchList } from '#lib/server/import-stories.ts';
import { jsonBatchObjects, type UndoRecord } from '#lib/server/import-json.ts';
import { displaySettings } from '#lib/server/page-data.ts';
import { error, fail, redirect } from '@sveltejs/kit';

export async function load({ params }) {
	const batch = await getBatch(Number(params.id));
	if (!batch) error(404, 'Import not found.');
	if (batch.mode === 'ehive') redirect(303, `/admin/import/ehive/${batch.id}`);
	const json = batch.mode === 'json';
	const stories = batch.mode === 'stories';
	const done = batch.status === 'imported' || batch.status === 'undone';
	const checked = batch.status === 'checked';
	const [display, check, jsonCheck, storiesCheck, objects, storyList] = await Promise.all([
		displaySettings(),
		checked && !json && !stories ? dryRun(batch) : Promise.resolve(null),
		checked && json ? jsonDryRun(batch) : Promise.resolve(null),
		checked && stories ? storiesDryRun(batch) : Promise.resolve(null),
		done && !stories ? (json ? jsonBatchObjects(batch.undo as UndoRecord | null) : batchObjects(batch.id)) : Promise.resolve([]),
		done && stories ? storiesBatchList(batch.undo as UndoRecord | null) : Promise.resolve([])
	]);
	const { rows: _rows, undo: _undo, ...rest } = batch;
	return { batch: rest, check, jsonCheck, storiesCheck, objects, storyList, display };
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
	mapping: async ({ request, params }) => {
		const form = await request.formData();
		const mapping: Record<string, string> = {};
		for (const [k, v] of form.entries()) if (k.startsWith('map:')) mapping[k.slice(4)] = String(v);
		const mode = form.get('mode') === 'received' ? 'received' : 'accessioned';
		return run(async () => (await saveMapping(Number(params.id), mapping, mode), 'Checked again with your changes.'));
	},
	import: async ({ params, locals }) => run(async () => (await startImport(Number(params.id), locals.user!.id), 'Importing. This page updates when it is done.')),
	undo: async ({ params, locals }) =>
		run(async () => {
			const n = await undoImport(Number(params.id), locals.user!.id);
			const mode = (await getBatch(Number(params.id)))?.mode;
			return mode === 'stories' ? `Import undone: ${n} stories put back or retired.` : mode === 'json' ? `Import undone: ${n} objects put back.` : `Import undone: ${n} objects marked Deleted.`;
		}),
	cancel: async ({ params, locals }) => {
		const r = await run(async () => (await cancelBatch(Number(params.id), locals.user!.id), 'Cancelled.'));
		if ('ok' in r) {
			const mode = (await getBatch(Number(params.id)))?.mode;
			redirect(303, mode === 'stories' ? '/admin/import/stories' : mode === 'json' ? '/admin/import/json' : '/admin/import');
		}
		return r;
	}
};
