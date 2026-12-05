/**
 * One loan: details, objects, status steps and documents. Actions save details, change status
 * (Mark as out, Mark as returned and so on), add or remove objects, record borrowed objects,
 * fill insurance from valuations, and manage the loan's documents.
 */

import { todayIn } from '#lib/format.ts';
import { ATTACHMENT_ACCEPT, AttachmentRuleError, attachmentsForLoan, queuePreview, setAttachmentActive, updateAttachment, uploadLoanDocuments } from '#lib/server/attachments.ts';
import { contactOptions } from '#lib/server/contacts.ts';
import { getLookups } from '#lib/server/lookups.ts';
import {
	addObjects,
	changeStatus,
	dueState,
	fillInsurance,
	getLoan,
	insuranceFromValuations,
	LOAN_STATUSES,
	loanStatusLabel,
	LoanRuleError,
	nextStatuses,
	recordBorrowed,
	removeObjects,
	updateLoan,
	type LoanStatus
} from '#lib/server/loans.ts';
import { ObjectRuleError } from '#lib/server/objects.ts';
import { displaySettings, ids, locationOptions, optDate, optInt, optStr, str } from '#lib/server/page-data.ts';
import { getSetting } from '#lib/server/settings.ts';
import { error, fail } from '@sveltejs/kit';
import { loanInput } from '../loan-input.ts';

function loanId(params: { id: string }) {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(404, 'Loan not found');
	return id;
}

export async function load({ params, url }) {
	const id = loanId(params);
	const rec = await getLoan(id);
	if (!rec) error(404, 'Loan not found');
	const retired = url.searchParams.get('retired') === '1';
	const [contacts, display, locations, documents, insurance, lookups, loans] = await Promise.all([
		contactOptions(),
		displaySettings(),
		locationOptions(),
		attachmentsForLoan(id, retired),
		insuranceFromValuations(id),
		getLookups(['object_type']),
		getSetting('loans')
	]);
	const today = todayIn(display.timeZone);
	return {
		...rec,
		contacts: rec.party.active || contacts.some((c) => c.id === rec.party.id) ? contacts : [{ id: rec.party.id, name: rec.party.name, kind: rec.party.kind }, ...contacts],
		display,
		locations: locations.filter((l) => !l.onLoan),
		documents,
		showRetired: retired,
		attachmentAccept: ATTACHMENT_ACCEPT,
		insurance,
		objectTypes: lookups.object_type.filter((t) => t.active),
		next: nextStatuses(rec.loan.status),
		due: dueState(rec.loan.status, rec.loan.dueDate, today, loans.dueSoonDays),
		dueSoonDays: loans.dueSoonDays,
		today
	};
}

async function run(fn: () => Promise<string>) {
	try {
		return { ok: await fn() };
	} catch (e) {
		if (e instanceof LoanRuleError || e instanceof ObjectRuleError || e instanceof AttachmentRuleError) return fail(400, { error: e.message });
		throw e;
	}
}

const plural = (n: number, word = 'object') => `${n} ${word}${n === 1 ? '' : 's'}`;

export const actions = {
	save: async ({ request, params, locals }) => {
		const form = await request.formData();
		return run(async () => ((await updateLoan(loanId(params), loanInput(form), locals.user!.id)) ? 'Loan saved.' : 'Nothing changed.'));
	},
	status: async ({ request, params, locals }) => {
		const form = await request.formData();
		const to = str(form, 'to') as LoanStatus;
		if (!LOAN_STATUSES.includes(to)) return fail(400, { error: 'Choose a step.' });
		return run(async () => {
			const r = await changeStatus(loanId(params), to, { date: optDate(form, 'date'), note: optStr(form, 'note'), locationId: optInt(form, 'locationId') }, locals.user!.id);
			const label = loanStatusLabel(r.loan.direction, to);
			if (to === 'active' && r.loan.direction === 'out') return `Marked as Out. ${plural(r.count)} moved to On loan.`;
			if (to === 'active') return `Marked as In. ${plural(r.count)} moved to the location you chose.`;
			if (to === 'returned' && r.loan.direction === 'out') return `Marked as Returned. ${plural(r.count)} moved back.`;
			if (to === 'returned') return `Marked as Returned. ${plural(r.count)} recorded as gone back to the lender.`;
			return `Marked as ${label}.`;
		});
	},
	add: async ({ request, params, locals }) => {
		const form = await request.formData();
		return run(async () => {
			const r = await addObjects(loanId(params), ids(form), locals.user!.id);
			return `${plural(r.added)} added.${r.skipped ? ` ${plural(r.skipped)} left out because they are not accessioned, are leaving or are on another loan.` : ''}`;
		});
	},
	remove: async ({ request, params, locals }) => {
		const form = await request.formData();
		return run(async () => `${plural(await removeObjects(loanId(params), ids(form), locals.user!.id))} removed from the loan.`);
	},
	record: async ({ request, params, locals }) => {
		const form = await request.formData();
		const titles = form.getAll('title').map((v) => String(v));
		const types = form.getAll('objectTypeId').map((v) => Number(v) || null);
		const descriptions = form.getAll('description').map((v) => String(v).trim() || null);
		const items = titles.map((title, i) => ({ title, objectTypeId: types[i] ?? null, description: descriptions[i] ?? null })).filter((x) => x.title.trim());
		return run(async () => `${plural(await recordBorrowed(loanId(params), items, locals.user!.id))} recorded on the loan.`);
	},
	fillInsurance: async ({ params, locals }) =>
		run(async () => {
			const r = await fillInsurance(loanId(params), locals.user!.id);
			return `Insurance value set from ${plural(r.count, 'valuation')}.${r.missing ? ` ${plural(r.missing)} had no insurance valuation, so check the total.` : ''}`;
		}),
	docUpload: async ({ request, params, locals }) => {
		const form = await request.formData();
		const files = form.getAll('files').filter((f): f is File => f instanceof File);
		return run(async () => `${plural((await uploadLoanDocuments(loanId(params), files, locals.user!.id)).length, 'document')} attached.`);
	},
	docUpdate: async ({ request, locals }) => {
		const form = await request.formData();
		const id = optInt(form, 'id');
		if (!id) return fail(400, { error: 'Document not found.' });
		return run(async () => {
			await updateAttachment(id, { title: str(form, 'title'), description: optStr(form, 'description'), visibility: 'private', restrictedReasonId: null }, locals.user!.id);
			return 'Document saved.';
		});
	},
	docRetire: async ({ request, locals }) => {
		const form = await request.formData();
		const id = optInt(form, 'id');
		if (!id) return fail(400, { error: 'Document not found.' });
		return run(async () => {
			await setAttachmentActive(id, false, locals.user!.id);
			return 'Document retired. Turn on Show retired to see it again.';
		});
	},
	docRestore: async ({ request, locals }) => {
		const form = await request.formData();
		const id = optInt(form, 'id');
		if (!id) return fail(400, { error: 'Document not found.' });
		return run(async () => {
			await setAttachmentActive(id, true, locals.user!.id);
			return 'Document restored.';
		});
	},
	docPreview: async ({ request }) => {
		const form = await request.formData();
		const id = optInt(form, 'id');
		if (id) await queuePreview(id);
		return { ok: 'Making the preview again.' };
	}
};
