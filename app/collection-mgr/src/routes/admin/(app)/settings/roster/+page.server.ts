/**
 * Settings, Roster: the roster switch, calendar hours, weeks of repeats, email notice times and
 * roster duties.
 */

import { addDuty, listDuties, RosterError, updateDuty } from '#lib/server/roster.ts';
import { getSetting, saveSetting } from '#lib/server/settings.ts';
import { fail } from '@sveltejs/kit';

export async function load() {
	const [roster, duties, features] = await Promise.all([getSetting('roster'), listDuties(true), getSetting('features')]);
	return { roster, rosterOn: features.staffRoster, duties: duties.map((d) => ({ id: d.id, name: d.name, active: d.active })) };
}

const NOTIFY = ['off', 'immediate', 'daily', 'weekly'] as const;

export const actions = {
	toggle: async ({ request, locals }) => {
		const on = (await request.formData()).get('staffRoster') === 'on';
		await saveSetting('features', { staffRoster: on }, locals.user!.id);
		return {
			ok: on
				? 'Roster switched on. Roster and Messages are now in the menu.'
				: 'Roster switched off. Its pages, emails and calendar links are hidden; nothing has been deleted.'
		};
	},
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const whole = (k: string, min: number, max: number) => {
			const n = Number(form.get(k));
			return Number.isInteger(n) && n >= min && n <= max ? n : null;
		};
		const weeksAhead = whole('weeksAhead', 1, 104);
		const dayStartHour = whole('dayStartHour', 0, 23);
		const dayEndHour = whole('dayEndHour', 1, 24);
		const digestHour = whole('digestHour', 0, 23);
		const digestDay = whole('digestDay', 0, 6);
		const reminderHour = whole('reminderHour', 0, 23);
		const defaultNotify = String(form.get('defaultNotify'));
		if (weeksAhead === null) return fail(400, { error: 'Weeks ahead must be a whole number from 1 to 104.' });
		if (dayStartHour === null || dayEndHour === null || dayEndHour <= dayStartHour) return fail(400, { error: 'The calendar day must start before it ends (hours 0 to 24).' });
		if (digestHour === null || digestDay === null || reminderHour === null) return fail(400, { error: 'Choose the summary and reminder times.' });
		if (!NOTIFY.includes(defaultNotify as (typeof NOTIFY)[number])) return fail(400, { error: 'Choose the starting email choice.' });
		await saveSetting(
			'roster',
			{
				weeksAhead,
				dayStartHour,
				dayEndHour,
				digestHour,
				digestDay,
				reminderHour,
				defaultNotify: defaultNotify as (typeof NOTIFY)[number],
				defaultReminder: form.get('defaultReminder') === 'on',
				calendarFeeds: form.get('calendarFeeds') === 'on'
			},
			locals.user!.id
		);
		return { ok: 'Roster settings saved.' };
	},
	addDuty: async ({ request, locals }) => {
		const form = await request.formData();
		try {
			const d = await addDuty(String(form.get('name') ?? ''), locals.user!.id);
			return { ok: `${d.name} added to the Duties list.`, added: true };
		} catch (err) {
			if (err instanceof RosterError) return fail(400, { error: err.message });
			throw err;
		}
	},
	updateDuty: async ({ request, locals }) => {
		const form = await request.formData();
		const active = form.get('active');
		try {
			await updateDuty(Number(form.get('id')), { name: form.has('name') ? String(form.get('name')) : undefined, active: active === null ? undefined : active === 'true' }, locals.user!.id);
			return { ok: active === 'false' ? 'Duty retired.' : active === 'true' ? 'Duty restored.' : 'Duty renamed.' };
		} catch (err) {
			if (err instanceof RosterError) return fail(400, { error: err.message });
			throw err;
		}
	}
};
