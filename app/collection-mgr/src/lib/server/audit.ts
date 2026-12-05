/**
 * Change history. Every create, edit and status change writes one `audit_log` row with a field
 * by field difference, shown on each record's History tab. Secrets are never written.
 */

import { db, schema } from './db';

export type Changes = Record<string, { before: unknown; after: unknown }>;

/** Fields whose values must never be written to the audit log. */
const REDACT = new Set(['passwordEncrypted', 'password']);

/** Field by field difference between two flat objects. */
export function diff(before: Record<string, unknown> | null, after: Record<string, unknown>): Changes {
	const out: Changes = {};
	const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after)]);
	for (const k of keys) {
		const b = before?.[k];
		const a = after[k];
		if (JSON.stringify(b) !== JSON.stringify(a)) {
			out[k] = REDACT.has(k) ? { before: '(hidden)', after: '(changed)' } : { before: b ?? null, after: a ?? null };
		}
	}
	return out;
}

/** Write one change history row. Call it after every create, edit or status change. */
export async function audit(entry: {
	userId: string | null;
	table: string;
	recordId: string | number;
	action: string;
	changes?: Changes | null;
	note?: string | null;
}, exec: Pick<ReturnType<typeof db>, 'insert'> = db()) {
	await exec
		.insert(schema.auditLog)
		.values({
			userId: entry.userId,
			tableName: entry.table,
			recordId: String(entry.recordId),
			action: entry.action,
			changes: entry.changes && Object.keys(entry.changes).length ? entry.changes : null,
			note: entry.note ?? null
		});
}
