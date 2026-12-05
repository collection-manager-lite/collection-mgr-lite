/**
 * Dashboard: numbers for the six stage cards, the Stories card and Recent activity. Totals are
 * cached briefly (capacity work, the Team, 4 December 2026) so a large collection stays fast.
 */

import { db, schema } from '#lib/server/db.ts';
import { getSettings } from '#lib/server/settings.ts';
import { dashboardCounts } from '#lib/server/objects.ts';
import { mediaAttentionCounts } from '#lib/server/media.ts';
import { todayIn } from '#lib/format.ts';
import { changesSincePublish } from '#lib/server/site.ts';
import { exitCounts } from '#lib/server/exits.ts';
import { storyCounts } from '#lib/server/stories.ts';
import { cached } from '#lib/server/cache.ts';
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
		getSettings('features', 'regional', 'records')
	]);
	const year = Number(todayIn(settings.regional.timeZone).slice(0, 4));
	// The counts read every record, so they are reused for the time set in Settings, Defaults.
	const [objects, media, siteChanges, exits, stories] = await cached(`dashboard:${settings.records.waitingDays}:${year}`, () =>
		Promise.all([dashboardCounts(settings.records.waitingDays, year), mediaAttentionCounts(), changesSincePublish(), exitCounts(year), storyCounts()]),
		settings.records.countCacheSeconds ?? 60
	);
	// Show names, not ids, in Recent activity.
	const userIds = recent.filter((r) => r.table === 'user').map((r) => r.recordId);
	// Some entries are not about one record (a CSV export is logged as recordId "export"), so keep whole numbers only.
	const numericIds = (table: string) => recent.filter((r) => r.table === table).map((r) => Number(r.recordId)).filter(Number.isInteger);
	const locIds = numericIds('location');
	const objIds = numericIds('object');
	const [users, locations, objs] = await Promise.all([
		userIds.length
			? d.select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(inArray(schema.user.id, userIds))
			: [],
		locIds.length
			? d.select({ id: schema.location.id, name: schema.location.name }).from(schema.location).where(inArray(schema.location.id, locIds))
			: [],
		objIds.length
			? d
					.select({ id: schema.object.id, name: schema.object.objectNumber, title: schema.object.title })
					.from(schema.object)
					.where(inArray(schema.object.id, objIds))
			: []
	]);
	const labels = new Map<string, string>([
		...users.map((u) => [`user:${u.id}`, u.name] as [string, string]),
		...locations.map((l) => [`location:${l.id}`, l.name] as [string, string]),
		...objs.map((o) => [`object:${o.id}`, `${o.name} ${o.title}`] as [string, string])
	]);
	const objectNumbers = new Map(objs.map((o) => [String(o.id), o.name]));
	return {
		counts: { locations: locs?.n ?? 0, displayLocations: display?.n ?? 0 },
		objects,
		media,
		siteChanges,
		exits,
		stories,
		waitingDays: settings.records.waitingDays,
		valuationYears: settings.records.valuationYears,
		year,
		features: settings.features,
		timeZone: settings.regional.timeZone,
		dateFormat: settings.regional.dateFormat,
		recent: recent.map((r) => ({
			...r,
			label: labels.get(`${r.table}:${r.recordId}`) ?? r.recordId,
			href: r.table === 'object' && objectNumbers.has(r.recordId) ? `/admin/objects/${objectNumbers.get(r.recordId)}` : null
		}))
	};
}
