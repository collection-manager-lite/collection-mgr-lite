/**
 * Lockout safeguards for user management (pure functions, unit tested).
 *
 * - An Admin cannot deactivate their own account.
 * - An Admin cannot remove their own Admin role.
 * - The last active Admin cannot be deactivated or made a User or Staff.
 */
export type Role = 'admin' | 'user' | 'staff';

export const ROLES: Role[] = ['admin', 'user', 'staff'];

export function asRole(v: unknown): Role {
	return v === 'admin' || v === 'staff' ? v : 'user';
}

export interface UserState {
	id: string;
	role: Role;
	active: boolean;
}

export interface UserChange {
	role?: Role;
	active?: boolean;
}

export function checkUserChange(
	actorId: string,
	target: UserState,
	change: UserChange,
	activeAdminCount: number
): string | null {
	const self = actorId === target.id;
	if (self && change.active === false) return 'You cannot deactivate your own account.';
	if (self && target.role === 'admin' && change.role !== undefined && change.role !== 'admin') return 'You cannot remove your own Admin role.';
	const losesAdmin =
		target.role === 'admin' && target.active && (change.active === false || (change.role !== undefined && change.role !== 'admin'));
	if (losesAdmin && activeAdminCount <= 1) return 'This is the last active Admin. Make someone else an Admin first.';
	return null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateNewUser(input: { firstName: string; lastName: string; email: string; role: string }) {
	const errors: Record<string, string> = {};
	if (!input.firstName.trim()) errors.firstName = 'Enter a first name.';
	if (!input.lastName.trim()) errors.lastName = 'Enter a last name.';
	if (!EMAIL_RE.test(input.email.trim())) errors.email = 'Enter a valid email address.';
	if (!ROLES.includes(input.role as Role)) errors.role = 'Choose a role.';
	return errors;
}

export function isValidEmail(email: string) {
	return EMAIL_RE.test(email.trim());
}
