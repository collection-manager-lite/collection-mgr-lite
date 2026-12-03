import { describe, expect, it } from 'vitest';
import { daysUntil, dueState, loanStatusText, partyRole } from '../src/lib/loans.ts';

describe('loan due dates', () => {
	it('counts whole days', () => {
		expect(daysUntil('2026-12-10', '2026-12-03')).toBe(7);
		expect(daysUntil('2026-12-01', '2026-12-03')).toBe(-2);
		expect(daysUntil(null, '2026-12-03')).toBeNull();
	});
	it('flags only loans that are out or in', () => {
		expect(dueState('active', '2026-12-01', '2026-12-03', 30)).toBe('overdue');
		expect(dueState('active', '2026-12-03', '2026-12-03', 30)).toBe('soon');
		expect(dueState('active', '2027-01-02', '2026-12-03', 30)).toBe('soon');
		expect(dueState('active', '2027-01-03', '2026-12-03', 30)).toBeNull();
		expect(dueState('agreed', '2026-12-01', '2026-12-03', 30)).toBeNull();
		expect(dueState('returned', '2026-12-01', '2026-12-03', 30)).toBeNull();
		expect(dueState('active', null, '2026-12-03', 30)).toBeNull();
	});
});

describe('loan wording', () => {
	it('reads active as Out or In', () => {
		expect(loanStatusText('out', 'active')).toBe('Out');
		expect(loanStatusText('in', 'active')).toBe('In');
		expect(loanStatusText('in', 'cancelled')).toBe('Cancelled');
		expect(partyRole('out')).toBe('Borrower');
		expect(partyRole('in')).toBe('Lender');
	});
});
