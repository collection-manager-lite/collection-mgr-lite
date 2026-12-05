/**
 * Reads the loan form shared by the new loan page and the loan page.
 */

import type { LoanInput } from '#lib/server/loans.ts';
import { optDate, optInt, optNum, optStr } from '#lib/server/page-data.ts';

/** Read the loan form (loan-form.svelte). */
export function loanInput(form: FormData): LoanInput {
	return {
		partyId: optInt(form, 'partyId'),
		partyName: optStr(form, 'partyName'),
		contactName: optStr(form, 'contactName'),
		purpose: optStr(form, 'purpose'),
		venue: optStr(form, 'venue'),
		startDate: optDate(form, 'startDate'),
		dueDate: optDate(form, 'dueDate'),
		insuranceValue: optNum(form, 'insuranceValue'),
		insuranceCurrency: optStr(form, 'insuranceCurrency'),
		insuranceNote: optStr(form, 'insuranceNote'),
		creditLine: optStr(form, 'creditLine'),
		conditions: optStr(form, 'conditions'),
		notes: optStr(form, 'notes')
	};
}
