/** Loan wording shared by the browser and the server. */

export type LoanDirectionText = 'out' | 'in';

/** The status word shown for a loan: active loans read Out or In by direction. */
export function loanStatusText(direction: LoanDirectionText, status: string): string {
	if (status === 'active') return direction === 'out' ? 'Out' : 'In';
	return ({ requested: 'Requested', agreed: 'Agreed', returned: 'Returned', closed: 'Closed', cancelled: 'Cancelled' } as Record<string, string>)[status] ?? status;
}

/** Who the other side is: the borrower of a loan out, the lender of a loan in. */
export const partyRole = (direction: LoanDirectionText) => (direction === 'out' ? 'Borrower' : 'Lender');

export const LOAN_STATUS_ORDER = ['requested', 'agreed', 'active', 'returned', 'closed', 'cancelled'] as const;

export type DueState = 'overdue' | 'soon' | null;

/** Whole days from `today` to `due` (both YYYY-MM-DD). Negative means the date has passed. */
export function daysUntil(due: string | null, today: string): number | null {
	if (!due) return null;
	return Math.round((Date.parse(due) - Date.parse(today)) / 86_400_000);
}

/** Only loans that are Out or In (status active) can be due back. */
export function dueState(status: string, due: string | null, today: string, soonDays: number): DueState {
	if (status !== 'active') return null;
	const d = daysUntil(due, today);
	if (d === null) return null;
	if (d < 0) return 'overdue';
	if (d <= soonDays) return 'soon';
	return null;
}
