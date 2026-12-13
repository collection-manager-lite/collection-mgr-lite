/**
 * Edit the catalogue fields of one object. Measurements are typed in the chosen units and
 * stored in millimetres and grams; "part of" accepts an object or accession number. User fields
 * appear in the section an Admin chose (Settings, User fields). Hazards (Handling) are staff only.
 */

import { getObjectByNumber, ObjectRuleError, updateObject, type ObjectPatch } from '#lib/server/objects.ts';
import { formContext, optDate, optInt, optNum, optStr, str } from '#lib/server/page-data.ts';
import { db, schema } from '#lib/server/db.ts';
import { displayToG, displayToMm } from '#lib/units.ts';
import { userFieldsFor } from '#lib/server/user-fields.ts';
import { userFieldsFromForm } from '#lib/user-fields.ts';
import { error, fail, redirect } from '@sveltejs/kit';
import { and, eq, ne, sql } from 'drizzle-orm';

export async function load({ params, locals }) {
	const rec = await getObjectByNumber(params.number);
	if (!rec) error(404, `There is no object numbered ${params.number}.`);
	if (rec.object.status === 'deleted' || rec.object.status === 'exited') redirect(303, `/admin/objects/${params.number}`);
	const [ctx, userFields, tags] = await Promise.all([
		formContext(),
		userFieldsFor('object', locals.user?.role),
		db()
			.execute(sql`SELECT DISTINCT unnest(subject_tags) AS t FROM object WHERE status <> 'deleted' ORDER BY 1 LIMIT 500`)
			.then((r) => (r as unknown as { t: string }[]).map((x) => x.t))
	]);
	return { ...rec, ...ctx, userFields, tagSuggestions: tags };
}

export const actions = {
	default: async ({ request, params, locals }) => {
		const form = await request.formData();
		const [row] = await db().select({ id: schema.object.id }).from(schema.object).where(eq(schema.object.objectNumber, params.number));
		if (!row) error(404, 'Object not found.');
		const { units } = (await formContext([])).display;
		// Only the user fields this person sees are on the form; the others (restricted, retired) keep their values.
		const fields = userFieldsFromForm(form, await userFieldsFor('object', locals.user?.role));
		if (fields.errors.length) return fail(400, { error: fields.errors.join(' ') });

		let parentId: number | null = null;
		const partOf = str(form, 'partOf');
		if (partOf) {
			const [p] = await db()
				.select({ id: schema.object.id })
				.from(schema.object)
				.where(and(sql`(upper(${schema.object.objectNumber}) = upper(${partOf}) OR lower(${schema.object.accessionNumber}) = lower(${partOf}))`, ne(schema.object.status, 'deleted')));
			if (!p) return fail(400, { error: `No object has the number ${partOf}. Use its object or accession number.` });
			parentId = p.id;
		}
		const v = str(form, 'visibility');
		const patch: ObjectPatch = {
			title: str(form, 'title'),
			description: optStr(form, 'description'),
			objectTypeId: optInt(form, 'objectTypeId'),
			materialIds: form.getAll('materialIds').map(Number).filter(Number.isInteger),
			hazardIds: [...new Set(form.getAll('hazardIds').map(Number).filter(Number.isInteger))],
			hazardNote: optStr(form, 'hazardNote'),
			subjectTags: [...new Set(str(form, 'subjectTags').split(',').map((t) => t.trim()).filter(Boolean))],
			maker: optStr(form, 'maker'),
			dateMade: optStr(form, 'dateMade'),
			dateMadeFrom: optInt(form, 'dateMadeFrom'),
			dateMadeTo: optInt(form, 'dateMadeTo'),
			heightMm: displayToMm(optNum(form, 'height'), units),
			widthMm: displayToMm(optNum(form, 'width'), units),
			depthMm: displayToMm(optNum(form, 'depth'), units),
			weightG: displayToG(optNum(form, 'weight'), units),
			dimensionsNote: optStr(form, 'dimensionsNote'),
			creditLine: optStr(form, 'creditLine'),
			conditionId: optInt(form, 'conditionId'),
			conditionNote: optStr(form, 'conditionNote'),
			conditionDate: optDate(form, 'conditionDate'),
			inscription: optStr(form, 'inscription'),
			notes: optStr(form, 'notes'),
			parentId,
			collectionGroupId: optInt(form, 'collectionGroupId'),
			visibility: v === 'public' || v === 'restricted' ? v : 'private',
			restrictedReasonId: optInt(form, 'restrictedReasonId'),
			restrictedNote: optStr(form, 'restrictedNote'),
			entryReasonId: optInt(form, 'entryReasonId'),
			entryNote: optStr(form, 'entryNote'),
			userFields: fields.values
		};
		if (form.has('acquisitionMethodId')) {
			patch.acquisitionMethodId = optInt(form, 'acquisitionMethodId');
			patch.acquisitionDate = optDate(form, 'acquisitionDate');
			patch.acquisitionNote = optStr(form, 'acquisitionNote');
			patch.titleTransferred = form.get('titleTransferred') === 'on';
		}
		try {
			await updateObject(row.id, patch, locals.user!.id);
		} catch (err) {
			if (err instanceof ObjectRuleError) return fail(400, { error: err.message });
			throw err;
		}
		redirect(303, `/admin/objects/${params.number}?saved=${encodeURIComponent('Record saved.')}`);
	}
};
