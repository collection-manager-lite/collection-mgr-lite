import { redirect } from '@sveltejs/kit';
import { getSettings } from '#lib/server/settings.ts';
import type { DatePickerSettings } from '#lib/components/date-picker.svelte';

export async function load({ locals }) {
	if (!locals.user) redirect(303, '/admin/signin');
	const { regional, records } = await getSettings('regional', 'records');
	// Every date picker takes these from the Regional defaults.
	const dates: DatePickerSettings = {
		format: regional.dateFormat,
		weekStartsOn: regional.weekStart ?? 1,
		timeZone: regional.timeZone,
		locale: 'en-AU'
	};
	// Tables start with this many rows until a person picks their own.
	return { user: locals.user, dates, tablePageSize: records.pageSize };
}
