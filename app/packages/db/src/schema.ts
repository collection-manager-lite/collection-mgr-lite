/**
 * Database schema for Collection Manager Lite.
 *
 * Phase 0: staff users and Better Auth's own tables, settings, the location
 * tree, Admin pick lists and the audit log.
 * Phase 1: objects, parties, collection groups, movements, procedure events,
 * media, rights statements and valuations.
 * Phase 2: website builds (publish history) and the public view (see
 * migrations/0004_public_view.sql), object exit and CSV import batches.
 * Phase 2 also adds stories and attachments (public views in 0006).
 * Phase 3: open API keys, then loans in and out (loan, loan_object), then
 * stocktake (stocktake, stocktake_item, stocktake_event) and the Missing flag
 * on objects.
 * Staff roster: roster_duty, roster_series, roster_entry, unavailability,
 * message, message_read and roster_notice, plus the Staff role.
 * User fields: user_field definitions, with values in object.user_fields and
 * collection_group.user_fields (replacing the five fixed custom fields).
 *
 * Hard rule: nothing is physically deleted. Records are retired with an
 * `active` flag (or a status), and the app's database role has no DELETE
 * permission on these tables (see sql/grants.sql). Better Auth's session and
 * verification tables are the only exception, because sign in codes and
 * sessions expire.
 *
 * TODO(debt): This module is large and getting hard to review; split it by concern when next touched (docs/SECURITY-REVIEW.md, Technical debt 6).
 */
import { sql } from 'drizzle-orm';
import {
	type AnyPgColumn,
	bigint,
	boolean,
	check,
	index,
	integer,
	date,
	jsonb,
	numeric,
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

/** admin and user manage the collection; staff (volunteers and the like) see only the roster, messages, their profile and help. */
export const roleEnum = pgEnum('user_role', ['admin', 'user', 'staff']);

/** How a person gets roster email notices (Profile). Null on the user means the starting choice in Settings, Roster. */
export const rosterNotifyEnum = pgEnum('roster_notify', ['off', 'immediate', 'daily', 'weekly']);

/** Staff users. Better Auth reads and writes this table; extra fields are ours. */
export const user = pgTable('user', {
	id: text('id').primaryKey(),
	/** Better Auth requires a display name; we keep it as "First Last". */
	name: text('name').notNull(),
	firstName: text('first_name').notNull(),
	lastName: text('last_name').notNull(),
	email: text('email').notNull().unique(),
	emailVerified: boolean('email_verified').notNull().default(false),
	/** Profile picture: path under the media volume (avatars/...), a small square made by sharp. Null shows initials. */
	image: text('image'),
	/** Profile: what the person does here, such as "Volunteer guide". Not the same as role, which sets permissions. */
	jobRole: text('job_role'),
	/** Profile: a few sentences about the person, plain text. */
	bio: text('bio'),
	role: roleEnum('role').notNull().default('user'),
	/** Roster: may add, change and cancel roster entries and read every roster message. Admins always may. */
	canManageRoster: boolean('can_manage_roster').notNull().default(false),
	/** Roster email notices; null follows the starting choice in Settings, Roster. */
	rosterNotify: rosterNotifyEnum('roster_notify'),
	/** Email the day before each duty; null follows Settings, Roster. */
	rosterReminder: boolean('roster_reminder'),
	/** SHA-256 of the person's private calendar feed token (the token itself is shown once). */
	calendarFeedHash: text('calendar_feed_hash').unique(),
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

/**
 * Sign in limits (security review M1, the Team, 5 December 2026). One row per email address
 * ("email:<address>") and per client address ("ip:<address>"): how many codes were asked for in
 * the current window, how many wrong codes were tried, and a lock time. Rows are
 * counters for expiring auth data, so the app may delete old ones (like session rows).
 */
export const signInLimit = pgTable('sign_in_limit', {
	key: text('key').primaryKey(),
	windowStart: timestamp('window_start', { withTimezone: true }).notNull().defaultNow(),
	codes: integer('codes').notNull().default(0),
	wrongGuesses: integer('wrong_guesses').notNull().default(0),
	lockedUntil: timestamp('locked_until', { withTimezone: true }),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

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
		/** Short unique code, for example STORE-A-B3. Used in CSV import and on labels. */
		code: text('code').notNull(),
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
		uniqueIndex('location_code_uq').on(sql`upper(${t.code})`),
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
	'entry_reason',
	'hazard'
]);


/** All Admin managed pick lists. Retired values stay on old records. */
export const lookup = pgTable(
	'lookup',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		list: lookupListEnum('list').notNull(),
		label: text('label').notNull(),
		/**
		 * Optional guidance shown with the value. Hazard types use it for the handling note
		 * staff see in the object's warning (the Team, 13 December 2026).
		 */
		note: text('note'),
		sortOrder: integer('sort_order').notNull().default(0),
		active: boolean('active').notNull().default(true),
		...timestamps
	},
	(t) => [uniqueIndex('lookup_list_label_uq').on(t.list, t.label)]
);

// ---------------------------------------------------------------------------
// User fields (Admin defined extra fields, no fixed limit)
// ---------------------------------------------------------------------------

/** What a user field holds. Mirrors USER_FIELD_TYPES in the staff app (src/lib/user-fields.ts). */
export const userFieldTypeEnum = pgEnum('user_field_type', ['text', 'longtext', 'number', 'date', 'boolean', 'choice', 'link']);

/** Which records a user field is on. More record types can be added to this enum later. */
export const userFieldRecordEnum = pgEnum('user_field_record', ['object', 'collection', 'story']);

/**
 * One Admin defined field (the Team, 10 December 2026). Values live in the
 * record's `user_fields` jsonb, keyed by `code`, which the database makes from
 * the id (UF-0001) so it never changes. Fields are retired, never deleted, and
 * a retired field keeps its values.
 */
export const userField = pgTable(
	'user_field',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		code: text('code')
			.notNull()
			.generatedAlwaysAs(sql`'UF-' || lpad(id::text, 4, '0')`),
		recordType: userFieldRecordEnum('record_type').notNull(),
		/** Page section id (see USER_FIELD_SECTIONS in the staff app). */
		section: text('section').notNull().default('more'),
		name: text('name').notNull(),
		description: text('description'),
		dataType: userFieldTypeEnum('data_type').notNull(),
		/** Pick list choices, for data type choice. */
		choices: text('choices').array().notNull().default(sql`'{}'::text[]`),
		required: boolean('required').notNull().default(false),
		showOnWebsite: boolean('show_on_website').notNull().default(false),
		showInApi: boolean('show_in_api').notNull().default(false),
		/** Admins only, and never on the website or API whatever the switches say. */
		restricted: boolean('restricted').notNull().default(false),
		sortOrder: integer('sort_order').notNull().default(0),
		active: boolean('active').notNull().default(true),
		/** The fixed custom field slot this field replaced (text1 to date2), so old files still import. */
		legacyKey: text('legacy_key'),
		createdBy: text('created_by').references(() => user.id),
		updatedBy: text('updated_by').references(() => user.id),
		...timestamps
	},
	(t) => [
		uniqueIndex('user_field_code_uq').on(t.code),
		uniqueIndex('user_field_legacy_key_uq').on(t.legacyKey),
		index('user_field_record_idx').on(t.recordType, t.active, t.sortOrder)
	]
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

// ---------------------------------------------------------------------------
// Phase 1: core records
// ---------------------------------------------------------------------------

export const visibilityEnum = pgEnum('visibility', ['public', 'private', 'restricted']);

/**
 * Object status, changed only by action buttons (see the design plan):
 * received > under_review > accessioned > exited, plus deleted (entered in
 * error, only before accessioning, Admin can restore).
 */
export const objectStatusEnum = pgEnum('object_status', ['received', 'under_review', 'accessioned', 'exited', 'deleted']);

/** Acquisition decision taken while an object is in Object entry. */
export const decisionEnum = pgEnum('acquisition_decision', ['approved', 'declined']);

export const partyKindEnum = pgEnum('party_kind', ['person', 'organisation', 'unknown']);

/** People and organisations. Contact details are staff only, never public. */
export const party = pgTable(
	'party',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		name: text('name').notNull(),
		kind: partyKindEnum('kind').notNull().default('person'),
		email: text('email'),
		phone: text('phone'),
		address: text('address'),
		notes: text('notes'),
		active: boolean('active').notNull().default(true),
		createdBy: text('created_by').references(() => user.id),
		updatedBy: text('updated_by').references(() => user.id),
		...timestamps
	},
	(t) => [index('party_name_idx').on(t.name)]
);

/** A collection received as a whole, such as a pottery collection. */
export const collectionGroup = pgTable('collection_group', {
	id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
	name: text('name').notNull(),
	description: text('description'),
	sourcePartyId: integer('source_party_id').references(() => party.id),
	acquisitionReference: text('acquisition_reference'),
	visibility: visibilityEnum('visibility').notNull().default('private'),
	active: boolean('active').notNull().default(true),
	/** Values of the Admin defined user fields for collections, keyed by field code. See user_field. */
	userFields: jsonb('user_fields').$type<Record<string, string | number | boolean>>().notNull().default({}),
	createdBy: text('created_by').references(() => user.id),
	updatedBy: text('updated_by').references(() => user.id),
	...timestamps
});

/** Reusable rights statements (Creative Commons and others). Admin managed. */
export const rights = pgTable('rights', {
	id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
	label: text('label').notNull(),
	licenceCode: text('licence_code'),
	url: text('url'),
	holder: text('holder'),
	notes: text('notes'),
	sortOrder: integer('sort_order').notNull().default(0),
	active: boolean('active').notNull().default(true),
	...timestamps
});

export const objectNumberSeq = 'object_number_seq';
export const receiptNumberSeq = 'receipt_number_seq';

/** One collection item or assembly. */
export const object = pgTable(
	'object',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		/** Permanent number given at entry, for example OBJ-000123. Never changes. */
		objectNumber: text('object_number').notNull().unique(),
		accessionNumber: text('accession_number').unique(),
		/** Hidden key so 2026.3.10 sorts after 2026.3.9. */
		accessionSortKey: text('accession_sort_key'),
		status: objectStatusEnum('status').notNull().default('received'),
		/** Status to go back to when an Admin restores a Deleted object. */
		statusBeforeDelete: objectStatusEnum('status_before_delete'),

		title: text('title').notNull(),
		description: text('description'),
		objectTypeId: integer('object_type_id').references(() => lookup.id),
		materialIds: integer('material_ids').array().notNull().default(sql`'{}'::integer[]`),
		/**
		 * Hazard types (lookup list "hazard") that need special handling. Staff only: never in the
		 * public view, website or open API. Any value shows a warning on the record and a hazard
		 * icon on its labels (the Team, 13 December 2026).
		 */
		hazardIds: integer('hazard_ids').array().notNull().default(sql`'{}'::integer[]`),
		/** Free text handling instructions for this object's hazards. Staff only. */
		hazardNote: text('hazard_note'),
		subjectTags: text('subject_tags').array().notNull().default(sql`'{}'::text[]`),
		maker: text('maker'),
		/** Free text, for example "about 1920s". */
		dateMade: text('date_made'),
		dateMadeFrom: integer('date_made_from'),
		dateMadeTo: integer('date_made_to'),
		/** Dimensions are stored in millimetres and grams whatever the display units. */
		heightMm: numeric('height_mm', { mode: 'number' }),
		widthMm: numeric('width_mm', { mode: 'number' }),
		depthMm: numeric('depth_mm', { mode: 'number' }),
		weightG: numeric('weight_g', { mode: 'number' }),
		dimensionsNote: text('dimensions_note'),
		creditLine: text('credit_line'),
		conditionId: integer('condition_id').references(() => lookup.id),
		conditionNote: text('condition_note'),
		conditionDate: date('condition_date'),
		inscription: text('inscription'),
		notes: text('notes'),

		parentId: integer('parent_id').references((): AnyPgColumn => object.id),
		collectionGroupId: integer('collection_group_id').references(() => collectionGroup.id),
		currentLocationId: integer('current_location_id')
			.notNull()
			.references(() => location.id),
		visibility: visibilityEnum('visibility').notNull().default('private'),
		restrictedReasonId: integer('restricted_reason_id').references(() => lookup.id),
		restrictedNote: text('restricted_note'),

		/** Values of the Admin defined user fields, keyed by field code (UF-0001). See user_field. */
		userFields: jsonb('user_fields').$type<Record<string, string | number | boolean>>().notNull().default({}),

		// Object entry
		receiptNumber: text('receipt_number'),
		entryDate: date('entry_date'),
		entryReasonId: integer('entry_reason_id').references(() => lookup.id),
		entryPartyId: integer('entry_party_id').references(() => party.id),
		entryNote: text('entry_note'),
		decision: decisionEnum('decision'),
		decisionAt: timestamp('decision_at', { withTimezone: true }),
		decisionBy: text('decision_by').references(() => user.id),
		decisionNote: text('decision_note'),

		// Acquisition and accessioning
		acquisitionMethodId: integer('acquisition_method_id').references(() => lookup.id),
		acquisitionPartyId: integer('acquisition_party_id').references(() => party.id),
		acquisitionDate: date('acquisition_date'),
		acquisitionNote: text('acquisition_note'),
		titleTransferred: boolean('title_transferred').notNull().default(false),
		accessionedAt: timestamp('accessioned_at', { withTimezone: true }),
		accessionedBy: text('accessioned_by').references(() => user.id),

		// Object exit: started (in progress), then completed (status exited)
		exitStartedAt: timestamp('exit_started_at', { withTimezone: true }),
		exitStartedBy: text('exit_started_by').references(() => user.id),
		exitReasonId: integer('exit_reason_id').references(() => lookup.id),
		exitPartyId: integer('exit_party_id').references(() => party.id),
		exitDate: date('exit_date'),
		exitAuthorisedBy: text('exit_authorised_by'),
		exitNote: text('exit_note'),
		exitedAt: timestamp('exited_at', { withTimezone: true }),
		exitedBy: text('exited_by').references(() => user.id),
		/** Status to go back to when an Admin reverses a completed exit. */
		statusBeforeExit: objectStatusEnum('status_before_exit'),

		/**
		 * Everything the Objects search box looks in (numbers, title, maker, receipt,
		 * subject tags, entry note, description), kept by Postgres and indexed with
		 * trigrams so a search reads the index instead of every row. Staff only.
		 */
		searchText: text('search_text').generatedAlwaysAs(
			sql`object_search_text(object_number, accession_number, title, maker, description, receipt_number, entry_note, subject_tags)`
		),

		/** Parts (not Deleted) directly under this object. Kept by a database trigger; used to show and sort the Parts column. */
		partsCount: integer('parts_count').notNull().default(0),
		/** Whether the object has an active primary image. Kept by a database trigger on media; used by lists, counts and sorts. */
		hasPrimaryImage: boolean('has_primary_image').notNull().default(false),

		/** CSV import batch that created this object, so a batch can be undone together. */
		importBatchId: integer('import_batch_id'),

		/** Missing: not found by a stocktake. A flag beside the status, cleared by Mark as found or a later stocktake. */
		missingAt: timestamp('missing_at', { withTimezone: true }),
		missingStocktakeId: integer('missing_stocktake_id').references((): AnyPgColumn => stocktake.id),

		createdBy: text('created_by').references(() => user.id),
		updatedBy: text('updated_by').references(() => user.id),
		...timestamps
	},
	(t) => [
		index('object_status_idx').on(t.status),
		index('object_location_idx').on(t.currentLocationId),
		index('object_parent_idx').on(t.parentId),
		index('object_group_idx').on(t.collectionGroupId),
		// Catalogue order (accession number, then object number) for lists, the API and exports.
		index('object_catalogue_order_idx').on(t.accessionSortKey, t.objectNumber),
		index('object_import_batch_idx').on(t.importBatchId),
		index('object_entry_party_idx').on(t.entryPartyId),
		index('object_search_trgm_idx').using('gin', sql`${t.searchText} gin_trgm_ops`),
		index('object_missing_idx').on(t.missingAt),
		// Small partial indexes for the subsets the dashboard, Objects counts and work queues read,
		// so those stay quick however large the collection grows.
		index('object_no_image_idx').on(t.status).where(sql`NOT ${t.hasPrimaryImage}`),
		index('object_missing_core_idx').on(t.status).where(sql`${t.objectTypeId} IS NULL OR ${t.description} IS NULL OR ${t.description} = ''`),
		index('object_entry_queue_idx').on(t.entryDate, t.id).where(sql`${t.status} IN ('received', 'under_review')`),
		index('object_exited_idx').on(t.exitedAt, t.id).where(sql`${t.status} = 'exited'`),
		index('object_exit_progress_idx').on(t.exitDate, t.exitStartedAt).where(sql`${t.exitStartedAt} IS NOT NULL`),
		index('object_title_sort_idx').on(sql`lower(${t.title})`, t.id),
		// Open API keyword search finds objects by type or material name through these.
		index('object_type_idx').on(t.objectTypeId),
		index('object_materials_idx').using('gin', t.materialIds),
		// Objects list filter "Hazardous" (hazard_ids <> '{}') and filtering by one hazard.
		index('object_hazards_idx').using('gin', t.hazardIds),
		check('object_not_own_parent', sql`${t.parentId} IS NULL OR ${t.parentId} <> ${t.id}`),
		check('object_accessioned_has_number', sql`${t.status} <> 'accessioned' OR ${t.accessionNumber} IS NOT NULL`),
		check('object_restricted_has_reason', sql`${t.visibility} <> 'restricted' OR ${t.restrictedReasonId} IS NOT NULL`)
	]
);

/** Location history, written automatically on every move. */
export const movement = pgTable(
	'movement',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		objectId: integer('object_id')
			.notNull()
			.references(() => object.id),
		fromLocationId: integer('from_location_id').references(() => location.id),
		toLocationId: integer('to_location_id')
			.notNull()
			.references(() => location.id),
		movedAt: timestamp('moved_at', { withTimezone: true }).notNull().defaultNow(),
		movedBy: text('moved_by').references(() => user.id),
		reason: text('reason')
	},
	(t) => [
		index('movement_object_idx').on(t.objectId, t.movedAt),
		index('movement_to_idx').on(t.toLocationId, t.movedAt),
		index('movement_at_idx').on(t.movedAt)
	]
);

export const procedureTypeEnum = pgEnum('procedure_type', [
	'entry',
	'review',
	'approve',
	'decline',
	'accession',
	'accession_number_change',
	'exit',
	'delete',
	'restore',
	'exit_start',
	'exit_cancel',
	'exit_reverse',
	'import',
	'import_undo',
	'loan_out',
	'loan_in',
	'loan_return',
	'missing',
	'found'
]);

/** Spectrum actions taken on an object, in order. */
export const procedureEvent = pgTable(
	'procedure_event',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		objectId: integer('object_id')
			.notNull()
			.references(() => object.id),
		type: procedureTypeEnum('type').notNull(),
		at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
		/** The date the action really happened, when different from when it was recorded. */
		eventDate: date('event_date'),
		userId: text('user_id').references(() => user.id),
		notes: text('notes'),
		/** Extra details, for example the accession number given. */
		details: jsonb('details')
	},
	(t) => [index('procedure_event_object_idx').on(t.objectId, t.at)]
);

export const mediaKindEnum = pgEnum('media_kind', ['image', 'audio', 'video']);
export const derivativeStatusEnum = pgEnum('derivative_status', ['pending', 'ready', 'failed', 'none']);

/** Files attached to objects. The files live on the /data/media volume, never in the database. */
export const media = pgTable(
	'media',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		objectId: integer('object_id')
			.notNull()
			.references(() => object.id),
		kind: mediaKindEnum('kind').notNull(),
		/** Path relative to the media folder. */
		originalPath: text('original_path').notNull(),
		originalFilename: text('original_filename').notNull(),
		mime: text('mime').notNull(),
		size: bigint('size', { mode: 'number' }).notNull(),
		checksum: text('checksum').notNull(),
		width: integer('width'),
		height: integer('height'),
		isPrimary: boolean('is_primary').notNull().default(false),
		sortOrder: integer('sort_order').notNull().default(0),
		caption: text('caption'),
		altText: text('alt_text'),
		visibility: visibilityEnum('visibility').notNull().default('private'),
		restrictedReasonId: integer('restricted_reason_id').references(() => lookup.id),
		rightsId: integer('rights_id').references(() => rights.id),
		/** { thumb: 'derived/12/thumb.webp', ... } */
		derivatives: jsonb('derivatives').notNull().default({}),
		derivativeStatus: derivativeStatusEnum('derivative_status').notNull().default('pending'),
		derivativeError: text('derivative_error'),
		active: boolean('active').notNull().default(true),
		createdBy: text('created_by').references(() => user.id),
		updatedBy: text('updated_by').references(() => user.id),
		...timestamps
	},
	(t) => [
		index('media_object_idx').on(t.objectId, t.sortOrder),
		// Hard rule 2: at most one primary media item per object.
		uniqueIndex('media_one_primary_uq')
			.on(t.objectId)
			.where(sql`${t.isPrimary} AND ${t.active}`),
		check('media_restricted_has_reason', sql`${t.visibility} <> 'restricted' OR ${t.restrictedReasonId} IS NOT NULL`)
	]
);

export const valuationTypeEnum = pgEnum('valuation_type', ['insurance', 'market', 'replacement', 'other']);

/** Valuations per object. Staff only: never on the website or API. */
export const valuation = pgTable(
	'valuation',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		objectId: integer('object_id')
			.notNull()
			.references(() => object.id),
		amount: numeric('amount', { precision: 14, scale: 2, mode: 'number' }).notNull(),
		currency: text('currency').notNull(),
		valuedOn: date('valued_on').notNull(),
		type: valuationTypeEnum('type').notNull().default('insurance'),
		valuer: text('valuer'),
		notes: text('notes'),
		active: boolean('active').notNull().default(true),
		createdBy: text('created_by').references(() => user.id),
		updatedBy: text('updated_by').references(() => user.id),
		...timestamps
	},
	(t) => [index('valuation_object_idx').on(t.objectId, t.valuedOn)]
);

// ---------------------------------------------------------------------------
// Phase 2: publishing the website
// ---------------------------------------------------------------------------

export const siteBuildStatusEnum = pgEnum('site_build_status', ['queued', 'running', 'succeeded', 'failed']);

/**
 * One row per "Publish website" run. The built files live in
 * /data/site/builds/<folder>; which build is live is kept in the `site`
 * settings group (currentBuildId, previousBuildId).
 */
export const siteBuild = pgTable(
	'site_build',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		status: siteBuildStatusEnum('status').notNull().default('queued'),
		/** manual (Publish button), auto (auto publish) or rollback. */
		trigger: text('trigger').notNull().default('manual'),
		folder: text('folder'),
		startedBy: text('started_by').references(() => user.id),
		queuedAt: timestamp('queued_at', { withTimezone: true }).notNull().defaultNow(),
		startedAt: timestamp('started_at', { withTimezone: true }),
		finishedAt: timestamp('finished_at', { withTimezone: true }),
		objectCount: integer('object_count'),
		imageCount: integer('image_count'),
		pageCount: integer('page_count'),
		sizeBytes: bigint('size_bytes', { mode: 'number' }),
		error: text('error'),
		log: text('log')
	},
	(t) => [index('site_build_queued_idx').on(t.queuedAt)]
);

// ---------------------------------------------------------------------------
// Phase 2: CSV import
// ---------------------------------------------------------------------------

export const importStatusEnum = pgEnum('import_status', ['checked', 'running', 'imported', 'failed', 'undone']);

/** One uploaded CSV file. The dry run is saved here so the import can run from it. */
export const importBatch = pgTable('import_batch', {
	id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
	status: importStatusEnum('status').notNull().default('checked'),
	filename: text('filename').notNull(),
	/** received (new arrivals) or accessioned (existing collection being moved in), json (a JSON objects file: adds and updates), stories (a JSON stories file) or ehive (an eHive CSV report, see app/collection-mgr/src/lib/server/import-ehive.ts). */
	mode: text('mode').notNull(),
	rowCount: integer('row_count').notNull().default(0),
	importedCount: integer('imported_count').notNull().default(0),
	/** CSV: { csvColumn: fieldKey }. eHive: the EhiveConfig (columns, locations, options, rights, images). */
	mapping: jsonb('mapping').notNull().default({}),
	/** Parsed rows waiting to be imported (cleared once imported). A JSON import keeps { objects: [...] } here, a stories import { stories: [...] }. */
	rows: jsonb('rows'),
	/** JSON and stories imports only: the values each change replaced, so Undo can put them back. */
	undo: jsonb('undo'),
	error: text('error'),
	createdBy: text('created_by').references(() => user.id),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	importedAt: timestamp('imported_at', { withTimezone: true }),
	undoneAt: timestamp('undone_at', { withTimezone: true }),
	undoneBy: text('undone_by').references(() => user.id)
});

// ---------------------------------------------------------------------------
// Phase 2: stories and attachments
// ---------------------------------------------------------------------------

/**
 * Stories about an object (zero to many): memories, oral history notes or
 * research. The body is Markdown. Published only when the story and its
 * object are both Public.
 */
export const story = pgTable(
	'story',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		objectId: integer('object_id')
			.notNull()
			.references(() => object.id),
		title: text('title').notNull(),
		body: text('body').notNull().default(''),
		/** Storyteller or credit, for example "As told by the donor's granddaughter". */
		storyteller: text('storyteller'),
		sourceNote: text('source_note'),
		featuredMediaId: integer('featured_media_id').references(() => media.id),
		sortOrder: integer('sort_order').notNull().default(0),
		visibility: visibilityEnum('visibility').notNull().default('private'),
		restrictedReasonId: integer('restricted_reason_id').references(() => lookup.id),
		/** Values of Admin defined user fields, keyed by field code (UF-0001). See user_field. */
		userFields: jsonb('user_fields').$type<Record<string, string | number | boolean>>().notNull().default({}),
		active: boolean('active').notNull().default(true),
		createdBy: text('created_by').references(() => user.id),
		updatedBy: text('updated_by').references(() => user.id),
		...timestamps
	},
	(t) => [
		index('story_object_idx').on(t.objectId, t.sortOrder),
		check('story_restricted_has_reason', sql`${t.visibility} <> 'restricted' OR ${t.restrictedReasonId} IS NOT NULL`)
	]
);

/**
 * Documents linked to an object (zero to many), such as deeds of gift,
 * receipts or condition reports. Kept apart from media: never the primary
 * image and never resized. PDFs get a first page preview image.
 */
export const attachment = pgTable(
	'attachment',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		/** The object the document belongs to, or null when it belongs to a loan. */
		objectId: integer('object_id').references(() => object.id),
		/** The loan the document belongs to (agreements, condition reports). Loan documents are always staff only. */
		loanId: integer('loan_id').references((): AnyPgColumn => loan.id),
		title: text('title').notNull(),
		description: text('description'),
		originalFilename: text('original_filename').notNull(),
		/** Path relative to the media folder. */
		path: text('path').notNull(),
		mime: text('mime').notNull(),
		size: bigint('size', { mode: 'number' }).notNull(),
		checksum: text('checksum').notNull(),
		/** First page image for PDFs, relative to the media folder. */
		previewPath: text('preview_path'),
		previewStatus: derivativeStatusEnum('preview_status').notNull().default('none'),
		pageCount: integer('page_count'),
		sortOrder: integer('sort_order').notNull().default(0),
		visibility: visibilityEnum('visibility').notNull().default('private'),
		restrictedReasonId: integer('restricted_reason_id').references(() => lookup.id),
		active: boolean('active').notNull().default(true),
		createdBy: text('created_by').references(() => user.id),
		updatedBy: text('updated_by').references(() => user.id),
		...timestamps
	},
	(t) => [
		index('attachment_object_idx').on(t.objectId, t.sortOrder),
		index('attachment_loan_idx').on(t.loanId, t.sortOrder),
		check('attachment_one_owner', sql`(${t.objectId} IS NULL) <> (${t.loanId} IS NULL)`),
		check('attachment_restricted_has_reason', sql`${t.visibility} <> 'restricted' OR ${t.restrictedReasonId} IS NOT NULL`)
	]
);

// ---------------------------------------------------------------------------
// Phase 3: open API keys
// ---------------------------------------------------------------------------

/**
 * Optional keys for the open API, so a collection can see who uses it. Only a
 * hash of the key is stored; the key is shown once when it is made. Keys are
 * never deleted: revoking sets active to false.
 */
export const apiKey = pgTable('api_key', {
	id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
	/** Who the key is for, for example "Trove" or "Council website". */
	name: text('name').notNull(),
	/** First characters of the key, shown so people can tell keys apart. */
	prefix: text('prefix').notNull(),
	keyHash: text('key_hash').notNull().unique(),
	note: text('note'),
	active: boolean('active').notNull().default(true),
	requestCount: integer('request_count').notNull().default(0),
	lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
	createdBy: text('created_by').references(() => user.id),
	revokedAt: timestamp('revoked_at', { withTimezone: true }),
	revokedBy: text('revoked_by').references(() => user.id),
	...timestamps
});

// ---------------------------------------------------------------------------
// Phase 3: loans in and out
// ---------------------------------------------------------------------------

export const loanOutNumberSeq = 'loan_out_number_seq';
export const loanInNumberSeq = 'loan_in_number_seq';

/** out: we lend objects to a borrower. in: we borrow objects from a lender. */
export const loanDirectionEnum = pgEnum('loan_direction', ['out', 'in']);

/**
 * requested > agreed > active (shown as Out or In) > returned > closed.
 * cancelled is for a loan that never went ahead (only before it is active).
 */
export const loanStatusEnum = pgEnum('loan_status', ['requested', 'agreed', 'active', 'returned', 'closed', 'cancelled']);

/** One loan out or loan in, covering any number of objects. Never deleted: cancelled or closed instead. */
export const loan = pgTable(
	'loan',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		/** LO-000001 or LI-000001 (prefixes in Settings, Defaults and numbering). Never changes. */
		loanNumber: text('loan_number').notNull().unique(),
		direction: loanDirectionEnum('direction').notNull(),
		status: loanStatusEnum('status').notNull().default('requested'),
		/** Borrower (loan out) or lender (loan in), from Contacts. */
		partyId: integer('party_id')
			.notNull()
			.references(() => party.id),
		/** Contact person at the borrower or lender, when different from the contact itself. */
		contactName: text('contact_name'),
		purpose: text('purpose'),
		venue: text('venue'),
		startDate: date('start_date'),
		dueDate: date('due_date'),
		agreedOn: date('agreed_on'),
		/** The day it went out (loan out) or came in (loan in). */
		activeOn: date('active_on'),
		returnedOn: date('returned_on'),
		closedOn: date('closed_on'),
		cancelledOn: date('cancelled_on'),
		/** Optional; staff only, like valuations. */
		insuranceValue: numeric('insurance_value', { precision: 14, scale: 2, mode: 'number' }),
		insuranceCurrency: text('insurance_currency'),
		insuranceNote: text('insurance_note'),
		/** Loans in: shown with borrowed objects on the website, for example "Lent by the State Library". */
		creditLine: text('credit_line'),
		/** Loan conditions printed on the agreement (display, handling, environment). */
		conditions: text('conditions'),
		/** Staff only. */
		notes: text('notes'),
		createdBy: text('created_by').references(() => user.id),
		updatedBy: text('updated_by').references(() => user.id),
		...timestamps
	},
	(t) => [
		index('loan_status_idx').on(t.direction, t.status),
		index('loan_party_idx').on(t.partyId),
		index('loan_due_idx').on(t.dueDate)
	]
);

/** The objects on a loan. Removing an object retires its row (active false). */
export const loanObject = pgTable(
	'loan_object',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		loanId: integer('loan_id')
			.notNull()
			.references(() => loan.id),
		objectId: integer('object_id')
			.notNull()
			.references(() => object.id),
		/** Loans out: where the object was before it went to the On loan location, so it can go back. */
		previousLocationId: integer('previous_location_id').references(() => location.id),
		note: text('note'),
		sortOrder: integer('sort_order').notNull().default(0),
		active: boolean('active').notNull().default(true),
		createdBy: text('created_by').references(() => user.id),
		updatedBy: text('updated_by').references(() => user.id),
		...timestamps
	},
	(t) => [
		uniqueIndex('loan_object_uq').on(t.loanId, t.objectId).where(sql`${t.active}`),
		index('loan_object_object_idx').on(t.objectId)
	]
);

// ---------------------------------------------------------------------------
// Phase 3: stocktake (Spectrum: Inventory)
// ---------------------------------------------------------------------------

export const stocktakeNumberSeq = 'stocktake_number_seq';

/** open (in progress) > finished, or cancelled (never counts, changes nothing). */
export const stocktakeStatusEnum = pgEnum('stocktake_status', ['open', 'finished', 'cancelled']);

/** How an object was recorded: camera scan, photo of a label, typed or USB scanner, ticked on the list, or with its whole. */
export const stocktakeMethodEnum = pgEnum('stocktake_method', ['scan', 'photo', 'typed', 'tick', 'whole']);

/** A misplaced object's review: moved to where it was found, or left as recorded. */
export const stocktakeReviewEnum = pgEnum('stocktake_review', ['moved', 'left']);

/** One stocktake of a location (and, by default, its sub-locations). Never deleted: cancelled instead. */
export const stocktake = pgTable(
	'stocktake',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		/** ST-000001 (prefix in Settings, Defaults and numbering). Never changes. */
		stocktakeNumber: text('stocktake_number').notNull().unique(),
		name: text('name'),
		status: stocktakeStatusEnum('status').notNull().default('open'),
		locationId: integer('location_id')
			.notNull()
			.references(() => location.id),
		includeSublocations: boolean('include_sublocations').notNull().default(true),
		notes: text('notes'),
		startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
		startedBy: text('started_by').references(() => user.id),
		finishedAt: timestamp('finished_at', { withTimezone: true }),
		finishedBy: text('finished_by').references(() => user.id),
		cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
		cancelledBy: text('cancelled_by').references(() => user.id),
		/** Totals kept when it finishes, so the list and report stay the same later. */
		expectedCount: integer('expected_count'),
		foundCount: integer('found_count'),
		missingCount: integer('missing_count'),
		misplacedCount: integer('misplaced_count'),
		unknownCount: integer('unknown_count'),
		createdBy: text('created_by').references(() => user.id),
		updatedBy: text('updated_by').references(() => user.id),
		...timestamps
	},
	(t) => [index('stocktake_status_idx').on(t.status), index('stocktake_location_idx').on(t.locationId)]
);

/**
 * One object in a stocktake: expected (in the location when it started) or found there unexpectedly.
 * Its found state is the result of the stocktake's events, latest action winning.
 */
export const stocktakeItem = pgTable(
	'stocktake_item',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		stocktakeId: integer('stocktake_id')
			.notNull()
			.references(() => stocktake.id),
		objectId: integer('object_id')
			.notNull()
			.references(() => object.id),
		/** In the location when the stocktake started. False for objects found here from somewhere else. */
		expected: boolean('expected').notNull(),
		/** The object's recorded location when it joined the stocktake. */
		expectedLocationId: integer('expected_location_id').references(() => location.id),
		foundAt: timestamp('found_at', { withTimezone: true }),
		foundBy: text('found_by').references(() => user.id),
		foundLocationId: integer('found_location_id').references(() => location.id),
		method: stocktakeMethodEnum('method'),
		conditionId: integer('condition_id').references(() => lookup.id),
		note: text('note'),
		review: stocktakeReviewEnum('review'),
		reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
		reviewedBy: text('reviewed_by').references(() => user.id),
		/** The latest event applied, and when it happened on the device, so older events never undo newer ones. */
		lastEventId: bigint('last_event_id', { mode: 'number' }),
		lastEventAt: timestamp('last_event_at', { withTimezone: true }),
		...timestamps
	},
	(t) => [
		uniqueIndex('stocktake_item_uq').on(t.stocktakeId, t.objectId),
		index('stocktake_item_object_idx').on(t.objectId),
		index('stocktake_item_event_idx').on(t.stocktakeId, t.lastEventId)
	]
);

/**
 * Every scan or tick, exactly as sent. client_id is made on the device, so a scan sent twice (for
 * example after the phone was offline) is stored once. Insert only.
 */
export const stocktakeEvent = pgTable(
	'stocktake_event',
	{
		id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
		stocktakeId: integer('stocktake_id')
			.notNull()
			.references(() => stocktake.id),
		clientId: text('client_id').notNull().unique(),
		userId: text('user_id').references(() => user.id),
		/** found, or not_found (a tick taken off). */
		action: text('action').notNull(),
		/** The object, when the code matched one. */
		objectId: integer('object_id').references(() => object.id),
		/** What was scanned or typed, as read. */
		code: text('code'),
		method: stocktakeMethodEnum('method'),
		locationId: integer('location_id').references(() => location.id),
		conditionId: integer('condition_id').references(() => lookup.id),
		note: text('note'),
		/** When it happened on the device (never later than when it arrived). */
		happenedAt: timestamp('happened_at', { withTimezone: true }).notNull(),
		receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
		/** applied, ignored (older than the latest action), unknown (no object matched) or late (arrived after it finished or was cancelled). */
		outcome: text('outcome').notNull(),
		device: text('device')
	},
	(t) => [index('stocktake_event_stocktake_idx').on(t.stocktakeId, t.id), index('stocktake_event_object_idx').on(t.objectId)]
);

/**
 * Each phone (and person) working on a stocktake, as it last checked in: how many scans it still
 * holds, the oldest of them, and how far its clock is from the server's. Lets the stocktake page
 * warn before Finish while phones still hold scans. One row per stocktake, device and person,
 * updated in place.
 */
export const stocktakeDevice = pgTable(
	'stocktake_device',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		stocktakeId: integer('stocktake_id')
			.notNull()
			.references(() => stocktake.id),
		/** A random code the phone makes once and keeps. */
		deviceId: text('device_id').notNull(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id),
		/** Scans still on the phone after its last check in. */
		waiting: integer('waiting').notNull().default(0),
		oldestWaitingAt: timestamp('oldest_waiting_at', { withTimezone: true }),
		/** Phone clock minus server clock, in milliseconds. */
		clockOffsetMs: integer('clock_offset_ms'),
		userAgent: text('user_agent'),
		firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
		lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [uniqueIndex('stocktake_device_uq').on(t.stocktakeId, t.deviceId, t.userId)]
);

// ---------------------------------------------------------------------------
// Staff roster
// ---------------------------------------------------------------------------

/** The Duties list (Settings, Roster): Museum duty, Front desk and so on. Retired, never deleted. */
export const rosterDuty = pgTable('roster_duty', {
	id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
	name: text('name').notNull().unique(),
	active: boolean('active').notNull().default(true),
	...timestamps
});

export const rosterFrequencyEnum = pgEnum('roster_frequency', ['weekly', 'fortnightly', 'monthly']);

/**
 * A repeating roster entry, for example museum duty every Saturday 10:00 to 16:00. Entries are
 * created from it up to a number of weeks ahead (Settings, Roster); created_to says how far.
 * Monthly repeats fall on the same weekday of the same week of the month (the 2nd Saturday).
 */
export const rosterSeries = pgTable('roster_series', {
	id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id),
	dutyId: integer('duty_id')
		.notNull()
		.references(() => rosterDuty.id),
	frequency: rosterFrequencyEnum('frequency').notNull(),
	/** Local times in the Regional time zone, HH:MM. */
	startTime: text('start_time').notNull(),
	endTime: text('end_time').notNull(),
	startsOn: date('starts_on').notNull(),
	/** Last day it may fall on; null repeats with no end. */
	endsOn: date('ends_on'),
	/** Entries exist up to and including this day. */
	createdTo: date('created_to').notNull(),
	note: text('note'),
	active: boolean('active').notNull().default(true),
	createdBy: text('created_by').references(() => user.id),
	updatedBy: text('updated_by').references(() => user.id),
	...timestamps
});

export const rosterEntryStatusEnum = pgEnum('roster_entry_status', ['scheduled', 'cancelled']);

/** One person on one duty at one time. Cancelled, never deleted. */
export const rosterEntry = pgTable(
	'roster_entry',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id),
		dutyId: integer('duty_id')
			.notNull()
			.references(() => rosterDuty.id),
		startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
		endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
		/** The local day it falls on (Regional time zone), for repeats and lists. */
		day: date('day').notNull(),
		note: text('note'),
		seriesId: integer('series_id').references(() => rosterSeries.id),
		status: rosterEntryStatusEnum('status').notNull().default('scheduled'),
		/** When the day before reminder went to this person. */
		remindedAt: timestamp('reminded_at', { withTimezone: true }),
		createdBy: text('created_by').references(() => user.id),
		updatedBy: text('updated_by').references(() => user.id),
		...timestamps
	},
	(t) => [
		index('roster_entry_time_idx').on(t.startsAt),
		index('roster_entry_user_idx').on(t.userId, t.startsAt),
		uniqueIndex('roster_entry_series_day_uq').on(t.seriesId, t.day)
	]
);

export const unavailabilityRepeatEnum = pgEnum('unavailability_repeat', ['none', 'weekly']);

/**
 * Time a person cannot be rostered. Once: starts_at to ends_at. Weekly: on the listed weekdays
 * (0 Sunday to 6 Saturday) from starts_on until ends_on (or for good), between start_time and
 * end_time, or all day when those are null. The reason is seen only by the person and roster managers.
 */
export const unavailability = pgTable(
	'unavailability',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id),
		repeat: unavailabilityRepeatEnum('repeat').notNull().default('none'),
		startsAt: timestamp('starts_at', { withTimezone: true }),
		endsAt: timestamp('ends_at', { withTimezone: true }),
		weekdays: integer('weekdays').array(),
		startTime: text('start_time'),
		endTime: text('end_time'),
		startsOn: date('starts_on'),
		endsOn: date('ends_on'),
		reason: text('reason'),
		active: boolean('active').notNull().default(true),
		createdBy: text('created_by').references(() => user.id),
		updatedBy: text('updated_by').references(() => user.id),
		...timestamps
	},
	(t) => [index('unavailability_user_idx').on(t.userId)]
);

/**
 * Roster messages. Everyone writes only to the roster managers' inbox: a message with no parent
 * starts a thread (with a subject), replies point at the thread's first message. thread_owner_id
 * is the person the thread is with; roster managers see every thread. Withdrawn, never deleted.
 */
export const message = pgTable(
	'message',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		threadOwnerId: text('thread_owner_id')
			.notNull()
			.references(() => user.id),
		senderId: text('sender_id')
			.notNull()
			.references(() => user.id),
		parentId: integer('parent_id').references((): AnyPgColumn => message.id),
		subject: text('subject'),
		body: text('body').notNull(),
		active: boolean('active').notNull().default(true),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [index('message_owner_idx').on(t.threadOwnerId), index('message_parent_idx').on(t.parentId, t.id)]
);

/** How far each person has read each thread. */
export const messageRead = pgTable(
	'message_read',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		threadId: integer('thread_id')
			.notNull()
			.references(() => message.id),
		userId: text('user_id')
			.notNull()
			.references(() => user.id),
		lastReadId: integer('last_read_id').notNull()
	},
	(t) => [uniqueIndex('message_read_uq').on(t.threadId, t.userId)]
);

/**
 * Roster email notices waiting to go out: a person's entry was added, changed or cancelled, or a
 * message arrived. Sent at once, in a daily or in a weekly summary, as each person chose.
 */
export const rosterNotice = pgTable(
	'roster_notice',
	{
		id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id),
		/** entry or message */
		kind: text('kind').notNull(),
		text: text('text').notNull(),
		/** Path inside the staff app, for example /admin/messages/12. */
		link: text('link'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		sentAt: timestamp('sent_at', { withTimezone: true })
	},
	(t) => [index('roster_notice_unsent_idx').on(t.userId, t.sentAt)]
);
