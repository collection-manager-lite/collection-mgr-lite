/**
 * The location hierarchy (Admin only). Every object has a location; locations have a unique
 * short code that CSV imports use, are never deleted (only retired), and cannot be moved under
 * their own children. The tree maths is in location-tree.ts so it can be unit tested.
 */

import { normaliseLocationCode, validLocationCode } from '#lib/numbering.ts';
import { and, asc, count, eq, ne, sql } from 'drizzle-orm';
import { audit, diff } from './audit';
import { db, schema } from './db';
import { buildTree, wouldCreateCycle, type LocationRow } from './location-tree';
import { getSetting } from './settings';

/** Thrown when a location change breaks a rule; routes show its message to the person. */
export class LocationRuleError extends Error {}

/** Every location as flat rows, in saved order. */
export async function allLocations(): Promise<LocationRow[]> {
	return db()
		.select({
			id: schema.location.id,
			parentId: schema.location.parentId,
			code: schema.location.code,
			name: schema.location.name,
			kind: schema.location.kind,
			sortOrder: schema.location.sortOrder,
			active: schema.location.active,
			isPublicDisplay: schema.location.isPublicDisplay,
			description: schema.location.description
		})
		.from(schema.location)
		.orderBy(asc(schema.location.sortOrder), asc(schema.location.name));
}

/** The location tree; retired locations only when asked. */
export async function locationTree(includeInactive = false) {
	const rows = await allLocations();
	return buildTree(includeInactive ? rows : rows.filter((r) => r.active));
}

type Kind = (typeof schema.locationKindEnum.enumValues)[number];

export interface LocationInput {
	code: string;
	name: string;
	kind: Kind;
	parentId: number | null;
	description?: string | null;
	isPublicDisplay?: boolean;
}

/** Codes are unique whatever their case, across active and retired locations. */
async function checkCode(raw: string, exceptId: number | null): Promise<string> {
	const problem = validLocationCode(raw);
	if (problem) throw new LocationRuleError(problem);
	const code = normaliseLocationCode(raw);
	const clash = await db()
		.select({ id: schema.location.id, name: schema.location.name })
		.from(schema.location)
		.where(
			exceptId === null
				? sql`upper(${schema.location.code}) = ${code}`
				: and(sql`upper(${schema.location.code}) = ${code}`, ne(schema.location.id, exceptId))
		);
	if (clash.length) throw new LocationRuleError(`The code ${code} is already used by ${clash[0].name}.`);
	return code;
}

/** Create a location with a unique code. */
export async function createLocation(input: LocationInput, userId: string) {
	const name = input.name.trim();
	if (!name) throw new LocationRuleError('Enter a name.');
	const code = await checkCode(input.code, null);
	const rows = await allLocations();
	if (input.parentId !== null && !rows.some((r) => r.id === input.parentId && r.active))
		throw new LocationRuleError('Choose an active parent location.');
	const siblings = rows.filter((r) => r.parentId === input.parentId);
	const sortOrder = siblings.length ? Math.max(...siblings.map((s) => s.sortOrder)) + 10 : 10;
	const [created] = await db()
		.insert(schema.location)
		.values({
			code,
			name,
			kind: input.kind,
			parentId: input.parentId,
			description: input.description?.trim() || null,
			isPublicDisplay: input.isPublicDisplay ?? false,
			sortOrder,
			createdBy: userId,
			updatedBy: userId
		})
		.returning();
	await audit({
		userId,
		table: 'location',
		recordId: created.id,
		action: 'create',
		changes: diff(null, { code, name, kind: input.kind, parentId: input.parentId })
	});
	return created;
}

/** Change a location's name, code or parent. A location cannot move under itself. */
export async function updateLocation(id: number, input: LocationInput, userId: string) {
	const rows = await allLocations();
	const current = rows.find((r) => r.id === id);
	if (!current) throw new LocationRuleError('Location not found.');
	const name = input.name.trim();
	if (!name) throw new LocationRuleError('Enter a name.');
	const code = await checkCode(input.code, id);
	if (input.parentId === id || wouldCreateCycle(rows, id, input.parentId))
		throw new LocationRuleError('A location cannot be placed inside itself.');
	if (input.parentId !== null && !rows.some((r) => r.id === input.parentId && r.active))
		throw new LocationRuleError('Choose an active parent location.');
	const next = {
		code,
		name,
		kind: input.kind,
		parentId: input.parentId,
		description: input.description?.trim() || null,
		isPublicDisplay: input.isPublicDisplay ?? current.isPublicDisplay
	};
	const changes = diff(
		{
			code: current.code,
			name: current.name,
			kind: current.kind,
			parentId: current.parentId,
			description: current.description ?? null,
			isPublicDisplay: current.isPublicDisplay
		},
		next
	);
	if (!Object.keys(changes).length) return;
	await db().update(schema.location).set({ ...next, updatedBy: userId }).where(eq(schema.location.id, id));
	await audit({ userId, table: 'location', recordId: id, action: 'update', changes });
}

/** Retire a location. Nothing is deleted; it can be restored. */
export async function setLocationActive(id: number, active: boolean, userId: string) {
	const rows = await allLocations();
	const current = rows.find((r) => r.id === id);
	if (!current) throw new LocationRuleError('Location not found.');
	if (!active) {
		const { intakeLocationId } = await getSetting('records');
		if (id === intakeLocationId)
			throw new LocationRuleError('This is the Intake location where new objects go, so it cannot be retired. You can rename it.');
		const { onLoanLocationId } = await getSetting('loans');
		if (id === onLoanLocationId)
			throw new LocationRuleError('This is the On loan location that loans use for objects lent out, so it cannot be retired. You can rename it.');
		if (rows.some((r) => r.parentId === id && r.active))
			throw new LocationRuleError('Retire or move the locations inside it first.');
		const [held] = await db()
			.select({ n: count() })
			.from(schema.object)
			.where(and(eq(schema.object.currentLocationId, id), ne(schema.object.status, 'deleted')));
		if ((held?.n ?? 0) > 0)
			throw new LocationRuleError(`${held.n} object${held.n === 1 ? ' is' : 's are'} still here. Move them somewhere else first.`);
	} else if (current.parentId !== null && !rows.some((r) => r.id === current.parentId && r.active)) {
		throw new LocationRuleError('Restore its parent location first.');
	}
	await db().update(schema.location).set({ active, updatedBy: userId }).where(eq(schema.location.id, id));
	await audit({
		userId,
		table: 'location',
		recordId: id,
		action: active ? 'restore' : 'retire',
		changes: { active: { before: !active, after: active } }
	});
}

/** Move a location up or down among its siblings. */
export async function moveLocation(id: number, direction: 'up' | 'down', userId: string) {
	const rows = await allLocations();
	const current = rows.find((r) => r.id === id);
	if (!current) throw new LocationRuleError('Location not found.');
	const siblings = rows
		.filter((r) => r.parentId === current.parentId && r.active)
		.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
	const i = siblings.findIndex((s) => s.id === id);
	const j = direction === 'up' ? i - 1 : i + 1;
	if (j < 0 || j >= siblings.length) return;
	[siblings[i], siblings[j]] = [siblings[j], siblings[i]];
	await db().transaction(async (tx) => {
		for (const [n, s] of siblings.entries()) {
			await tx.update(schema.location).set({ sortOrder: (n + 1) * 10 }).where(eq(schema.location.id, s.id));
		}
	});
	await audit({ userId, table: 'location', recordId: id, action: 'reorder', note: direction });
}
