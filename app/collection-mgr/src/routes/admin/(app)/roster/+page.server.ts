/**
 * Staff roster calendar (month, week, day, agenda). Roster managers create, update and cancel
 * entries; a clash with unavailability or another duty asks to confirm first.
 */

import { canManageRoster, isDay, stepDay, viewRange, viewTitle, zoned, type RosterView } from '#lib/roster.ts';
import { ClashWarning, RosterError, cancelEntry, createEntry, listDuties, loadRange, parseEntryForm, rosterPeople, updateEntry, type Show } from '#lib/server/roster.ts';
import { getSettings } from '#lib/server/settings.ts';
import { error, fail } from '@sveltejs/kit';

const VIEWS: RosterView[] = ['month', 'week', 'day', 'agenda'];
const SHOWS: Show[] = ['everyone', 'mine', 'with-me'];

export async function load({ locals, url }) {
	const viewer = locals.user!;
	const { regional, roster } = await getSettings('regional', 'roster');
	const today = zoned(new Date(), regional.timeZone).day;
	const view = (VIEWS.includes(url.searchParams.get('view') as RosterView) ? url.searchParams.get('view') : 'week') as RosterView;
	const dateParam = url.searchParams.get('date');
	const day = isDay(dateParam) ? dateParam : today;
	const show = (SHOWS.includes(url.searchParams.get('show') as Show) ? url.searchParams.get('show') : 'everyone') as Show;
	const dutyId = Number(url.searchParams.get('duty')) || null;
	const manager = canManageRoster(viewer);
	const personId = manager ? url.searchParams.get('person') || null : null;
	const weekStart = regional.weekStart ?? 1;
	const { from, to } = viewRange(view, day, weekStart);
	const [range, duties, people] = await Promise.all([loadRange(from, to, { show, dutyId, personId }, viewer), listDuties(), rosterPeople()]);
	return {
		view,
		day,
		today,
		from,
		to,
		title: viewTitle(view, from, to, day),
		prev: stepDay(view, day, -1),
		next: stepDay(view, day, 1),
		show,
		dutyId,
		personId,
		weekStart,
		manager,
		entries: range.entries,
		blocks: range.blocks,
		duties: duties.map((d) => ({ id: d.id, name: d.name })),
		people: people.map((p) => ({ id: p.id, name: `${p.firstName} ${p.lastName}`, image: p.image, jobRole: p.jobRole, firstName: p.firstName, lastName: p.lastName })),
		dayStartHour: roster.dayStartHour,
		dayEndHour: roster.dayEndHour
	};
}

function guardManager(user: App.Locals['user']) {
	if (!canManageRoster(user)) error(403, 'Only roster managers can change the roster.');
	return user!;
}

function clashFail(err: unknown) {
	if (err instanceof ClashWarning) {
		return fail(409, { clashes: err.clashes, error: null });
	}
	if (err instanceof RosterError) return fail(400, { error: err.message, clashes: null });
	throw err;
}

export const actions = {
	create: async ({ request, locals }) => {
		const actor = guardManager(locals.user);
		const form = await request.formData();
		try {
			const r = await createEntry(parseEntryForm(form), actor, form.get('confirm') === '1');
			return { ok: r.count === 1 ? 'Added to the roster.' : `Added ${r.count} entries to the roster.` };
		} catch (err) {
			return clashFail(err);
		}
	},
	update: async ({ request, locals }) => {
		const actor = guardManager(locals.user);
		const form = await request.formData();
		const scope = form.get('scope') === 'following' ? 'following' : 'one';
		try {
			const r = await updateEntry(Number(form.get('id')), parseEntryForm(form), scope, actor, form.get('confirm') === '1');
			return { ok: r.count === 1 ? 'Roster entry saved.' : `Saved ${r.count} roster entries.` };
		} catch (err) {
			return clashFail(err);
		}
	},
	cancel: async ({ request, locals }) => {
		const actor = guardManager(locals.user);
		const form = await request.formData();
		try {
			await cancelEntry(Number(form.get('id')), form.get('scope') === 'following' ? 'following' : 'one', actor);
			return { ok: 'Roster entry cancelled.' };
		} catch (err) {
			return clashFail(err);
		}
	}
};
