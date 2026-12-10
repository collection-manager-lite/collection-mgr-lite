/**
 * Stories page: stories across all objects, with bulk visibility, retire and restore, and a
 * story editor (save, retire, restore).
 */

import { getLookups } from '#lib/server/lookups.ts';
import { displaySettings, ids, optInt, optStr, str } from '#lib/server/page-data.ts';
import { addStory, listStories, setStoriesActive, setStoriesVisibility, setStoryActive, STORY_SORTS, storyCounts, storyUserFieldsFromForm, StoryRuleError, updateStory, type StoryInput } from '#lib/server/stories.ts';
import { userFieldsFor } from '#lib/server/user-fields.ts';
import { parseDateRange, tableQuery } from '#lib/table.ts';
import { fail } from '@sveltejs/kit';

export async function load({ url, locals }) {
	const display = await displaySettings();
	const sp = url.searchParams;
	const t = tableQuery(sp, STORY_SORTS, display.pageSize);
	const retired = sp.get('retired') === '1';
	const vis = sp.get('visibility');
	const [list, counts, lookups, storyFields] = await Promise.all([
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
		getLookups(['restricted_reason']),
		userFieldsFor('story', locals.user?.role, true)
	]);
	return { list, counts, retired, display, reasons: lookups.restricted_reason, storyFields };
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

const plural = (n: number) => `${n} ${n === 1 ? 'story' : 'stories'}`;
/** "2 stories changed." plus a note when some of the selection was left as it was. */
function done(n: number, asked: number, verb: string, left: string, tail = '') {
	const rest = asked - n;
	return `${plural(n)} ${verb}.${rest > 0 ? ` ${plural(rest)} left as ${rest === 1 ? 'it was' : 'they were'} (${left}).` : ''}${n > 0 ? tail : ''}`;
}

export const actions = {
	bulkVisibility: async ({ request, locals }) => {
		const form = await request.formData();
		const v = str(form, 'visibility');
		const vis = v === 'public' || v === 'restricted' ? v : 'private';
		const list = ids(form);
		return run(async () => done(await setStoriesVisibility(list, vis, optInt(form, 'restrictedReasonId'), locals.user!.id), list.length, 'changed', 'already that visibility, or on a read only object'));
	},
	bulkRetire: async ({ request, locals }) => {
		const form = await request.formData();
		const list = ids(form);
		return run(async () => done(await setStoriesActive(list, false, locals.user!.id), list.length, 'retired', 'already retired, or on a read only object', ' Turn on Show retired to see or restore them.'));
	},
	bulkRestore: async ({ request, locals }) => {
		const form = await request.formData();
		const list = ids(form);
		return run(async () => done(await setStoriesActive(list, true, locals.user!.id), list.length, 'restored', 'already active, or on a read only object'));
	},
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const storyId = optInt(form, 'storyId');
		return run(async () => {
			const input = { ...storyInput(form), userFields: await storyUserFieldsFromForm(form, locals.user?.role) };
			if (storyId) {
				await updateStory(storyId, input, locals.user!.id);
				return 'Story saved.';
			}
			const objectId = optInt(form, 'objectId');
			if (!objectId) throw new StoryRuleError('Choose the object the story is about.');
			await addStory(objectId, input, locals.user!.id);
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
