import { describe, expect, it } from 'vitest';
import { checkUserChange, validateNewUser } from '../src/lib/server/user-rules.ts';

const admin = { id: 'a', role: 'admin' as const, active: true };
const other = { id: 'b', role: 'admin' as const, active: true };
const user = { id: 'c', role: 'user' as const, active: true };

describe('user lockout safeguards', () => {
	it('blocks deactivating yourself', () => {
		expect(checkUserChange('a', admin, { active: false }, 2)).toMatch(/own account/);
	});
	it('blocks removing your own Admin role', () => {
		expect(checkUserChange('a', admin, { role: 'user' }, 2)).toMatch(/own Admin role/);
	});
	it('blocks deactivating the last active Admin', () => {
		expect(checkUserChange('x', other, { active: false }, 1)).toMatch(/last active Admin/);
		expect(checkUserChange('x', other, { role: 'user' }, 1)).toMatch(/last active Admin/);
	});
	it('allows deactivating another Admin when one remains', () => {
		expect(checkUserChange('a', other, { active: false }, 2)).toBeNull();
	});
	it('allows ordinary changes', () => {
		expect(checkUserChange('a', user, { role: 'admin' }, 1)).toBeNull();
		expect(checkUserChange('a', user, { active: false }, 1)).toBeNull();
		expect(checkUserChange('a', admin, { role: 'admin', active: true }, 1)).toBeNull();
	});
	it('validates new users', () => {
		expect(validateNewUser({ firstName: 'Jo', lastName: 'Lee', email: 'jo@example.org', role: 'user' })).toEqual({});
		expect(Object.keys(validateNewUser({ firstName: '', lastName: '', email: 'nope', role: 'boss' }))).toEqual([
			'firstName',
			'lastName',
			'email',
			'role'
		]);
	});
});
