import { allGroups, CatalogueRuleError, saveGroup, setGroupActive } from '#lib/server/catalogue.ts';
import { optStr, str } from '#lib/server/page-data.ts';
import { fail } from '@sveltejs/kit';

export async function load({ url }) {
	const showRetired = url.searchParams.get('retired') === '1';
	return { groups: await allGroups(showRetired), showRetired };
}

async function run(fn: () => Promise<unknown>, ok: string) {
	try {
		await fn();
		return { ok };
	} catch (err) {
		if (err instanceof CatalogueRuleError) return fail(400, { error: err.message });
		throw err;
	}
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const id = Number(form.get('id')) || null;
		const v = str(form, 'visibility');
		return run(
			() =>
				saveGroup(
					id,
					{
						name: str(form, 'name'),
						description: optStr(form, 'description'),
						acquisitionReference: optStr(form, 'acquisitionReference'),
						sourceName: optStr(form, 'sourceName'),
						visibility: v === 'public' ? 'public' : 'private'
					},
					locals.user!.id
				),
			id ? 'Collection saved.' : 'Collection added.'
		);
	},
	retire: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => setGroupActive(Number(form.get('id')), false, locals.user!.id), 'Collection retired.');
	},
	restore: async ({ request, locals }) => {
		const form = await request.formData();
		return run(() => setGroupActive(Number(form.get('id')), true, locals.user!.id), 'Collection restored.');
	}
};
