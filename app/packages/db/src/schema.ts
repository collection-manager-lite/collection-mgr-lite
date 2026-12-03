/**
 * Database schema for Collection Manager Lite.
 *
 * Phase 0 holds the foundation tables: staff users and Better Auth's own
 * tables, settings, the location tree, Admin pick lists and the audit log.
 * Object, media, party and the other collection tables arrive in Phase 1.
 *
 * Hard rule: nothing is physically deleted. Records are retired with an
 * `active` flag (or a status), and the app's database role has no DELETE
 * permission on these tables (see sql/grants.sql). Better Auth's session and
 * verification tables are the only exception, because sign in codes and
 * sessions expire.
 */
import { sql } from 'drizzle-orm';
import {
	type AnyPgColumn,
	bigint,
	boolean,
	check,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	text,
	timestamp,
	uniqueIndex
} from 'drizzle-orm/pg-core';

const timestamps = {
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true })
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date())
};

// ---------------------------------------------------------------------------
// Users and Better Auth tables
// ---------------------------------------------------------------------------

export const roleEnum = pgEnum('user_role', ['admin', 'user']);

/** Staff users. Better Auth reads and writes this table; extra fields are ours. */
export const user = pgTable('user', {
	id: text('id').primaryKey(),
	/** Better Auth requires a display name; we keep it as "First Last". */
	name: text('name').notNull(),
	firstName: text('first_name').notNull(),
	lastName: text('last_name').notNull(),
	email: text('email').notNull().unique(),
	emailVerified: boolean('email_verified').notNull().default(false),
	image: text('image'),
	role: roleEnum('role').notNull().default('user'),
	active: boolean('active').notNull().default(true),
	lastSignInAt: timestamp('last_sign_in_at', { withTimezone: true }),
	invitedAt: timestamp('invited_at', { withTimezone: true }),
	createdBy: text('created_by'),
	...timestamps
});

export const session = pgTable(
	'session',
	{
		id: text('id').primaryKey(),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		token: text('token').notNull().unique(),
		ipAddress: text('ip_address'),
		userAgent: text('user_agent'),
		userId: text('user_id')
			.notNull()
			.references(() => user.id),
		...timestamps
	},
	(t) => [index('session_user_idx').on(t.userId)]
);

/** Required by Better Auth; holds one row per user for the email OTP method. */
export const account = pgTable('account', {
	id: text('id').primaryKey(),
	accountId: text('account_id').notNull(),
	providerId: text('provider_id').notNull(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id),
	accessToken: text('access_token'),
	refreshToken: text('refresh_token'),
	idToken: text('id_token'),
	accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
	refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
	scope: text('scope'),
	password: text('password'),
	...timestamps
});

/** One time sign in codes (Better Auth). */
export const verification = pgTable(
	'verification',
	{
		id: text('id').primaryKey(),
		identifier: text('identifier').notNull(),
		value: text('value').notNull(),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		...timestamps
	},
	(t) => [index('verification_identifier_idx').on(t.identifier)]
);

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

/**
 * App configuration, one row per settings group (branding, regional, ...).
 * Defaults live in code (settings.ts), so a missing row means "use defaults".
 */
export const setting = pgTable('setting', {
	key: text('key').primaryKey(),
	value: jsonb('value').notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	updatedBy: text('updated_by').references(() => user.id)
});

// ---------------------------------------------------------------------------
// Locations
// ---------------------------------------------------------------------------

export const locationKindEnum = pgEnum('location_kind', [
	'site',
	'building',
	'room',
	'display',
	'storage',
	'unit'
]);

/** User defined tree of places. */
export const location = pgTable(
	'location',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		parentId: integer('parent_id').references((): AnyPgColumn => location.id),
		name: text('name').notNull(),
		kind: locationKindEnum('kind').notNull().default('room'),
		description: text('description'),
		sortOrder: integer('sort_order').notNull().default(0),
		isPublicDisplay: boolean('is_public_display').notNull().default(false),
		active: boolean('active').notNull().default(true),
		createdBy: text('created_by').references(() => user.id),
		updatedBy: text('updated_by').references(() => user.id),
		...timestamps
	},
	(t) => [
		index('location_parent_idx').on(t.parentId),
		check('location_not_own_parent', sql`${t.parentId} IS NULL OR ${t.parentId} <> ${t.id}`)
	]
);

// ---------------------------------------------------------------------------
// Pick lists
// ---------------------------------------------------------------------------

export const lookupListEnum = pgEnum('lookup_list', [
	'object_type',
	'material',
	'condition',
	'restricted_reason',
	'exit_reason',
	'acquisition_method',
	'entry_reason'
]);

/** All Admin managed pick lists. Retired values stay on old records. */
export const lookup = pgTable(
	'lookup',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		list: lookupListEnum('list').notNull(),
		label: text('label').notNull(),
		sortOrder: integer('sort_order').notNull().default(0),
		active: boolean('active').notNull().default(true),
		...timestamps
	},
	(t) => [uniqueIndex('lookup_list_label_uq').on(t.list, t.label)]
);

// ---------------------------------------------------------------------------
// Audit log
// ---------------------------------------------------------------------------

/** Full change history. The app role may insert and read, never update or delete. */
export const auditLog = pgTable(
	'audit_log',
	{
		id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
		at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
		userId: text('user_id').references(() => user.id),
		tableName: text('table_name').notNull(),
		recordId: text('record_id').notNull(),
		action: text('action').notNull(),
		/** { field: { before, after } } */
		changes: jsonb('changes'),
		note: text('note')
	},
	(t) => [index('audit_log_record_idx').on(t.tableName, t.recordId), index('audit_log_at_idx').on(t.at)]
);
