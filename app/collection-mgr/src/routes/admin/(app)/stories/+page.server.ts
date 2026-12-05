import { getLookups } from '#lib/server/lookups.ts';
import { displaySettings, optInt, optStr, str } from '#lib/server/page-data.ts';
import { addStory, listStories, setStoryActive, STORY_SORTS, storyCounts, StoryRuleError, updateStory, type StoryInput } from '#lib/server/stories.ts';
import { parseDateRange, tableQuery } from '#lib/table.ts';
import { fail } from '@sveltejs/kit';

export async function load({ url }) {
	const display = await displaySettings();
	const sp = url.searchParams;
	const t = tableQuery(sp, STORY_SORTS, display.pageSize);
	const retired = sp.get('retired') === '1';
	const vis = sp.get('visibility');
	const [list, counts, lookups] = await Promise.all([
		listStories(t.page, t.pageSize, {
			retired,
			objectLike: sp.get('object') ?? '',
			objectTitleLike: sp.get('objectTitle') ?? '',
			titleLike: sp.get('title') ?? '',
			tellerLike: sp.get('storyteller') ?? '',
			visibility: vis === 'public' || vis === 'private' || vis === 'restricted' ? vis : null,
			updatedRange: parseDateRange(sp.get('updated')),
			timeZone: display.timeZone,
			orderBy: t.sort ? { key: t.sort, dir: t.dir } : null
		}),
		storyCounts(),
		getLookups(['restricted_reason'])
	]);
	return { list, counts, retired, display, reasons: lookups.restricted_reason };
}

function storyInput(form: FormData): StoryInput {
	const v = str(form, 'visibility');
	return {
		title: str(form, 'title'),
		body: typeof form.get('body') === 'string' ? (form.get('body') as string) : '',
		storyteller: optStr(form, 'storyteller'),
		sourceNote: optStr(form, 'sourceNote'),
		featuredMediaId: optInt(form, 'featuredMediaId'),
		visibility: v === 'public' || v === 'restricted' ? v : 'private',
		restrictedReasonId: optInt(form, 'restrictedReasonId')
	};
}

async function run(fn: () => Promise<string>) {
	try {
		return { ok: await fn() };
	} catch (e) {
		if (e instanceof StoryRuleError) return fail(400, { error: e.message });
		throw e;
	}
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const storyId = optInt(form, 'storyId');
		return run(async () => {
			if (storyId) {
				await updateStory(storyId, storyInput(form), locals.user!.id);
				return 'Story saved.';
			}
			const objectId = optInt(form, 'objectId');
			if (!objectId) throw new StoryRuleError('Choose the object the story is about.');
			await addStory(objectId, storyInput(form), locals.user!.id);
			return 'Story added.';
		});
	},
	retire: async ({ request, locals }) => {
		const id = optInt(await request.formData(), 'storyId');
		if (!id) return fail(400, { error: 'Story not found.' });
		return run(async () => (await setStoryActive(id, false, locals.user!.id), 'Story retired. Turn on Show retired to see or restore it.'));
	},
	restore: async ({ request, locals }) => {
		const id = optInt(await request.formData(), 'storyId');
		if (!id) return fail(400, { error: 'Story not found.' });
		return run(async () => (await setStoryActive(id, true, locals.user!.id), 'Story restored.'));
	}
};
