/**
 * Loans page: loans out and loans in, with due soon and overdue flags.
 */

import { listLoans, loanTotals, type LoanDirection } from '#lib/server/loans.ts';
import { displaySettings } from '#lib/server/page-data.ts';

export async function load({ url }) {
	const totals = await loanTotals();
	const p = url.searchParams.get('tab');
	const direction: LoanDirection = p === 'in' || p === 'out' ? p : totals.out === 0 && totals.in > 0 ? 'in' : 'out';
	const [list, display] = await Promise.all([listLoans(direction), displaySettings()]);
	return { direction, list, totals, display };
}
