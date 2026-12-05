/**
 * Accession form for the selected objects. Load proposes Year.Acquisition.Item numbers; the
 * default action checks and saves them with the acquisition details (objects.ts, accession).
 */

import { accession, ObjectRuleError, partyNames, proposeAccessionNumbers } from '#lib/server/objects.ts';
import { formContext, optDate, optInt, optStr, str } from '#lib/server/page-data.ts';
import { db, schema } from '#lib/server/db.ts';
import { todayIn } from '#lib/format.ts';
import { error, fail, redirect } from '@sveltejs/kit';
import { eq, inArray } from 'drizzle-orm';

export async function load({ url }) {
	const ids = (url.searchParams.get('ids') ?? '')
		.split(',')
		.map(Number)
		.filter((n) => Number.isInteger(n) && n > 0);
	if (!ids.length) redirect(303, '/admin/accessioning');
	const together = url.searchParams.get('together') === '1';
	const ctx = await formContext(['acquisition_method']);
	const today = todayIn(ctx.display.timeZone);
	const proposal = await proposeAccessionNumbers(ids, together, Number(today.slice(0, 4)));
	if (!proposal.length) error(404, 'None of these objects can be accessioned. They may already have accession numbers.');
	const sources = await db()
		.select({ id: schema.object.id, partyId: schema.object.entryPartyId, name: schema.party.name })
		.from(schema.object)
		.leftJoin(schema.party, eq(schema.party.id, schema.object.entryPartyId))
		.where(inArray(schema.object.id, ids));
	const names = [...new Set(sources.map((s) => s.name).filter(Boolean))];
	return { ...ctx, proposal, together, today, sourceName: names.length === 1 ? names[0] : '', parties: await partyNames(), ids };
}

export const actions = {
	default: async ({ request, locals }) => {
		const form = await request.formData();
		const numbers: Record<number, string> = {};
		for (const [k, v] of form.entries()) {
			const m = /^num-(\d+)$/.exec(k);
			if (m) numbers[Number(m[1])] = String(v);
		}
		const groupChoice = str(form, 'group');
		try {
			const res = await accession(
				{
					numbers,
					acquisitionMethodId: optInt(form, 'acquisitionMethodId'),
					acquisitionParty: str(form, 'sourceName') ? { name: str(form, 'sourceName') } : null,
					acquisitionDate: optDate(form, 'acquisitionDate'),
					acquisitionNote: optStr(form, 'acquisitionNote'),
					titleTransferred: form.get('titleTransferred') === 'on',
					groupId: /^\d+$/.test(groupChoice) ? Number(groupChoice) : null,
					groupName: groupChoice === 'new' ? optStr(form, 'groupName') : null
				},
				locals.user!.id
			);
			redirect(303, `/admin/accessioning?tab=recent&saved=${encodeURIComponent(`${res.count} object${res.count === 1 ? '' : 's'} accessioned.`)}`);
		} catch (err) {
			if (err instanceof ObjectRuleError) return fail(400, { error: err.message });
			throw err;
		}
	}
};
