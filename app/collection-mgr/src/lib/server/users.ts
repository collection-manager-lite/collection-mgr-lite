/**
 * Staff user accounts managed in Settings, Users. Accounts are deactivated, never deleted, and
 * the lockout rules (user-rules.ts) stop the last Admin being removed.
 */

import { randomUUID } from 'node:crypto';
import { and, asc, count, eq } from 'drizzle-orm';
import { audit, diff } from './audit';
import { db, schema } from './db';
import { checkUserChange, type Role, type UserChange } from './user-rules';

/** How many users exist (zero means first run setup). */
export async function countUsers() {
	const [row] = await db().select({ n: count() }).from(schema.user);
	return row?.n ?? 0;
}

/** How many active Admins there are. */
export async function countActiveAdmins() {
	const [row] = await db()
		.select({ n: count() })
		.from(schema.user)
		.where(and(eq(schema.user.role, 'admin'), eq(schema.user.active, true)));
	return row?.n ?? 0;
}

/** Every user by name. */
export async function listUsers() {
	return db().select().from(schema.user).orderBy(asc(schema.user.firstName), asc(schema.user.lastName));
}

/** One user by id, or null. */
export async function getUser(id: string) {
	const rows = await db().select().from(schema.user).where(eq(schema.user.id, id));
	return rows[0] ?? null;
}

/** One user by email (any case), or null. */
export async function getUserByEmail(email: string) {
	const rows = await db()
		.select()
		.from(schema.user)
		.where(eq(schema.user.email, email.trim().toLowerCase()));
	return rows[0] ?? null;
}

/** Thrown when a user change breaks a rule; routes show its message to the person. */
export class UserRuleError extends Error {}

/** Create a user. Emails must be unique; the change history records who added them. */
export async function createUser(
	input: { firstName: string; lastName: string; email: string; role: Role; canManageRoster?: boolean },
	actorId: string | null
) {
	const email = input.email.trim().toLowerCase();
	if (await getUserByEmail(email)) throw new UserRuleError('Someone with that email address already exists.');
	const id = randomUUID();
	const firstName = input.firstName.trim();
	const lastName = input.lastName.trim();
	const values = {
		id,
		firstName,
		lastName,
		name: `${firstName} ${lastName}`,
		email,
		role: input.role,
		canManageRoster: input.role !== 'admin' && !!input.canManageRoster,
		active: true,
		emailVerified: false,
		invitedAt: new Date(),
		createdBy: actorId
	};
	await db().insert(schema.user).values(values);
	await audit({
		userId: actorId,
		table: 'user',
		recordId: id,
		action: 'create',
		changes: diff(null, { firstName, lastName, email, role: input.role, canManageRoster: values.canManageRoster, active: true })
	});
	return values;
}

/** Change a user's name, role, roster permission or active state, after checking the lockout rules. */
export async function updateUser(
	targetId: string,
	patch: UserChange & { firstName?: string; lastName?: string; canManageRoster?: boolean },
	actorId: string
) {
	const target = await getUser(targetId);
	if (!target) throw new UserRuleError('User not found.');
	const problem = checkUserChange(actorId, target, patch, await countActiveAdmins());
	if (problem) throw new UserRuleError(problem);

	const next = {
		firstName: patch.firstName?.trim() || target.firstName,
		lastName: patch.lastName?.trim() || target.lastName,
		role: patch.role ?? target.role,
		active: patch.active ?? target.active,
		// Admins always manage the roster, so the tick only matters for Users and Staff.
		canManageRoster: (patch.role ?? target.role) === 'admin' ? false : (patch.canManageRoster ?? target.canManageRoster)
	};
	const changes = diff(
		{ firstName: target.firstName, lastName: target.lastName, role: target.role, active: target.active, canManageRoster: target.canManageRoster },
		next
	);
	if (!Object.keys(changes).length) return target;
	await db()
		.update(schema.user)
		.set({ ...next, name: `${next.firstName} ${next.lastName}` })
		.where(eq(schema.user.id, targetId));
	await audit({ userId: actorId, table: 'user', recordId: targetId, action: 'update', changes });
	return { ...target, ...next };
}

/** Remember when an invitation email was sent. */
export async function markInvited(id: string) {
	await db().update(schema.user).set({ invitedAt: new Date() }).where(eq(schema.user.id, id));
}
