/**
 * Lockout safeguards for user management (pure functions, unit tested).
 *
 * - An Admin cannot deactivate their own account.
 * - An Admin cannot remove their own Admin role.
 * - The last active Admin cannot be deactivated or made a User.
 */
export type Role = 'admin' | 'user';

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
	if (self && target.role === 'admin' && change.role === 'user') return 'You cannot remove your own Admin role.';
	const losesAdmin =
		target.role === 'admin' && target.active && (change.active === false || change.role === 'user');
	if (losesAdmin && activeAdminCount <= 1) return 'This is the last active Admin. Make someone else an Admin first.';
	return null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateNewUser(input: { firstName: string; lastName: string; email: string; role: string }) {
	const errors: Record<string, string> = {};
	if (!input.firstName.trim()) errors.firstName = 'Enter a first name.';
	if (!input.lastName.trim()) errors.lastName = 'Enter a last name.';
	if (!EMAIL_RE.test(input.email.trim())) errors.email = 'Enter a valid email address.';
	if (input.role !== 'admin' && input.role !== 'user') errors.role = 'Choose a role.';
	return errors;
}

export function isValidEmail(email: string) {
	return EMAIL_RE.test(email.trim());
}
