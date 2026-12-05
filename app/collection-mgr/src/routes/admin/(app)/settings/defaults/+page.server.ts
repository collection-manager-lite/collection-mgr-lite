/**
 * Settings, Defaults: regional (date format, time zone, week start, currency, units), records,
 * numbering prefixes, upload limit, rows per page and cache times. ADR 0010.
 */

import { PAGE_SIZES } from '#lib/table.ts';
import { getSettings, saveSetting } from '#lib/server/settings.ts';
import { clearCached } from '#lib/server/cache.ts';
import { fail } from '@sveltejs/kit';

const CURRENCIES = [
	['AUD', 'Australian dollar'],
	['NZD', 'New Zealand dollar'],
	['GBP', 'British pound'],
	['EUR', 'Euro'],
	['USD', 'US dollar'],
	['CAD', 'Canadian dollar'],
	['FJD', 'Fijian dollar'],
	['PGK', 'Papua New Guinean kina'],
	['SGD', 'Singapore dollar'],
	['ZAR', 'South African rand']
] as const;

export async function load() {
	const s = await getSettings('regional', 'numbering', 'records');
	return {
		...s,
		currencies: CURRENCIES,
		timeZones: Intl.supportedValuesOf('timeZone')
	};
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const units = form.get('units') === 'imperial' ? 'imperial' : 'metric';
		const ws = Number(form.get('weekStart'));
		const weekStart = ([0, 1, 6] as const).find((x) => x === ws) ?? 1;
		const df = String(form.get('dateFormat'));
		const dateFormat = (['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'D MMM YYYY'] as const).find((x) => x === df) ?? 'YYYY-MM-DD';
		const timeZone = String(form.get('timeZone') ?? '');
		if (!Intl.supportedValuesOf('timeZone').includes(timeZone)) return fail(400, { error: 'Choose a time zone from the list.' });
		const currency = String(form.get('currency') ?? '').toUpperCase();
		if (!/^[A-Z]{3}$/.test(currency)) return fail(400, { error: 'Choose a currency.' });
		const uploadLimitMb = Number(form.get('uploadLimitMb'));
		if (!Number.isFinite(uploadLimitMb) || uploadLimitMb < 1 || uploadLimitMb > 10240)
			return fail(400, { error: 'Upload limit must be between 1 and 10240 MB.' });
		const objectPrefix = String(form.get('objectPrefix') ?? '').trim();
		if (!/^[A-Za-z0-9._/-]{0,12}$/.test(objectPrefix))
			return fail(400, { error: 'The prefix can have up to 12 letters, numbers, dots, dashes or slashes.' });
		const receiptPrefix = String(form.get('receiptPrefix') ?? '').trim();
		if (!/^[A-Za-z0-9._/-]{0,12}$/.test(receiptPrefix))
			return fail(400, { error: 'The receipt prefix can have up to 12 letters, numbers, dots, dashes or slashes.' });
		const receiptDigits = Number(form.get('receiptDigits'));
		if (![4, 5, 6, 7, 8].includes(receiptDigits)) return fail(400, { error: 'Choose how many receipt digits.' });
		const loanOutPrefix = String(form.get('loanOutPrefix') ?? '').trim();
		const loanInPrefix = String(form.get('loanInPrefix') ?? '').trim();
		if (![loanOutPrefix, loanInPrefix].every((x) => /^[A-Za-z0-9._/-]{1,12}$/.test(x)))
			return fail(400, { error: 'Loan prefixes need 1 to 12 letters, numbers, dots, dashes or slashes.' });
		if (loanOutPrefix.toUpperCase() === loanInPrefix.toUpperCase()) return fail(400, { error: 'Use different prefixes for loans out and loans in.' });
		const loanDigits = Number(form.get('loanDigits'));
		if (![4, 5, 6, 7, 8].includes(loanDigits)) return fail(400, { error: 'Choose how many loan number digits.' });
		const stocktakePrefix = String(form.get('stocktakePrefix') ?? '').trim();
		if (!/^[A-Za-z0-9._/-]{1,12}$/.test(stocktakePrefix))
			return fail(400, { error: 'The stocktake prefix needs 1 to 12 letters, numbers, dots, dashes or slashes.' });
		const stocktakeDigits = Number(form.get('stocktakeDigits'));
		if (![4, 5, 6, 7, 8].includes(stocktakeDigits)) return fail(400, { error: 'Choose how many stocktake number digits.' });
		const objectDigits = Number(form.get('objectDigits'));
		if (![4, 5, 6, 7, 8].includes(objectDigits)) return fail(400, { error: 'Choose how many digits.' });
		const waitingDays = Number(form.get('waitingDays'));
		if (!Number.isInteger(waitingDays) || waitingDays < 1 || waitingDays > 365)
			return fail(400, { error: 'Waiting time must be between 1 and 365 days.' });
		const valuationYears = Number(form.get('valuationYears'));
		if (!Number.isInteger(valuationYears) || valuationYears < 1 || valuationYears > 50)
			return fail(400, { error: 'Valuation age must be between 1 and 50 years.' });
		const pageSize = Number(form.get('pageSize'));
		if (!(PAGE_SIZES as readonly number[]).includes(pageSize)) return fail(400, { error: 'Choose how many rows to show per page.' });
		const countCacheSeconds = Number(form.get('countCacheSeconds'));
		if (!Number.isInteger(countCacheSeconds) || countCacheSeconds < 0 || countCacheSeconds > 3600)
			return fail(400, { error: 'Counts refresh time must be between 0 and 3600 seconds.' });
		const vis = String(form.get('defaultVisibility'));
		const defaultVisibility = vis === 'public' ? vis : 'private';

		const id = locals.user!.id;
		await saveSetting('regional', { units, dateFormat, weekStart, timeZone, currency, uploadLimitMb: Math.round(uploadLimitMb) }, id);
		await saveSetting('numbering', { objectPrefix, objectDigits, receiptPrefix, receiptDigits, loanOutPrefix, loanInPrefix, loanDigits, stocktakePrefix, stocktakeDigits }, id);
		await saveSetting('records', { waitingDays, valuationYears, defaultVisibility, pageSize, countCacheSeconds }, id);
		clearCached();
		return { ok: 'Defaults saved.' };
	}
};
