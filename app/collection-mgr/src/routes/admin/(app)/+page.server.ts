import { db, schema } from '#lib/server/db.ts';
import { getSettings } from '#lib/server/settings.ts';
import { and, count, desc, eq, inArray } from 'drizzle-orm';

export async function load() {
	const d = db();
	const [[locs], [display], recent, settings] = await Promise.all([
		d.select({ n: count() }).from(schema.location).where(eq(schema.location.active, true)),
		d
			.select({ n: count() })
			.from(schema.location)
			.where(and(eq(schema.location.active, true), eq(schema.location.isPublicDisplay, true))),
		d
			.select({
				id: schema.auditLog.id,
				at: schema.auditLog.at,
				table: schema.auditLog.tableName,
				recordId: schema.auditLog.recordId,
				action: schema.auditLog.action,
				firstName: schema.user.firstName,
				lastName: schema.user.lastName
			})
			.from(schema.auditLog)
			.leftJoin(schema.user, eq(schema.user.id, schema.auditLog.userId))
			.orderBy(desc(schema.auditLog.id))
			.limit(6),
		getSettings('features', 'regional')
	]);
	// Show names, not ids, in Recent activity.
	const userIds = recent.filter((r) => r.table === 'user').map((r) => r.recordId);
	const locIds = recent.filter((r) => r.table === 'location').map((r) => Number(r.recordId));
	const [users, locations] = await Promise.all([
		userIds.length
			? d.select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(inArray(schema.user.id, userIds))
			: [],
		locIds.length
			? d.select({ id: schema.location.id, name: schema.location.name }).from(schema.location).where(inArray(schema.location.id, locIds))
			: []
	]);
	const labels = new Map<string, string>([
		...users.map((u) => [`user:${u.id}`, u.name] as [string, string]),
		...locations.map((l) => [`location:${l.id}`, l.name] as [string, string])
	]);
	return {
		counts: { locations: locs?.n ?? 0, displayLocations: display?.n ?? 0 },
		features: settings.features,
		timeZone: settings.regional.timeZone,
		dateFormat: settings.regional.dateFormat,
		recent: recent.map((r) => ({ ...r, label: labels.get(`${r.table}:${r.recordId}`) ?? r.recordId }))
	};
}
