/**
 * Reading and saving Admin settings (ADR 0010). Defaults and types live in @cml/db
 * (packages/db/src/settings.ts); saved values are merged over them, so a new setting needs no
 * data migration.
 */

import { mergeSetting, settingDefaults, type SettingsKey, type SettingsMap } from '@cml/db';
import { eq } from 'drizzle-orm';
import { audit, diff } from './audit';
import { db, schema } from './db';

/**
 * Settings are read on almost every request (branding, features), so they are
 * cached in memory. Saving clears the cache, and it also reloads every 30 seconds.
 */
let cache: Partial<SettingsMap> | null = null;
let loadedAt = 0;
/** Changes made outside this process, such as by cml-seed, show within this time. */
const CACHE_MS = 30_000;

async function loadAll(): Promise<Partial<SettingsMap>> {
	const rows = await db().select().from(schema.setting);
	const out: Partial<SettingsMap> = {};
	for (const key of Object.keys(settingDefaults) as SettingsKey[]) {
		const row = rows.find((r) => r.key === key);
		(out as Record<string, unknown>)[key] = mergeSetting(key, row?.value);
	}
	return out;
}

/** One settings group, saved values merged over the defaults. Cached for 30 seconds. */
export async function getSetting<K extends SettingsKey>(key: K): Promise<SettingsMap[K]> {
	if (!cache || Date.now() - loadedAt > CACHE_MS) {
		cache = await loadAll();
		loadedAt = Date.now();
	}
	return structuredClone(cache[key] as SettingsMap[K]);
}

/** Several settings groups at once. */
export async function getSettings<K extends SettingsKey>(...keys: K[]): Promise<Pick<SettingsMap, K>> {
	const out = {} as Pick<SettingsMap, K>;
	for (const k of keys) out[k] = await getSetting(k);
	return out;
}

/** Save a whole settings group (merged with defaults) and record the change. */
export async function saveSetting<K extends SettingsKey>(
	key: K,
	patch: Partial<SettingsMap[K]>,
	userId: string | null,
	opts: { audit?: boolean } = {}
): Promise<SettingsMap[K]> {
	const before = await getSetting(key);
	const value = mergeSetting(key, { ...before, ...patch });
	await db()
		.insert(schema.setting)
		.values({ key, value, updatedBy: userId, updatedAt: new Date() })
		.onConflictDoUpdate({
			target: schema.setting.key,
			set: { value, updatedBy: userId, updatedAt: new Date() }
		});
	cache = null;
	if (opts.audit !== false) {
		const changes = diff(before as unknown as Record<string, unknown>, value as unknown as Record<string, unknown>);
		if (Object.keys(changes).length) {
			await audit({ userId, table: 'setting', recordId: key, action: 'update', changes });
		}
	}
	return value;
}

/** Forget the cached settings so the next read loads them again. */
export function clearSettingsCache() {
	cache = null;
}

/** True when a settings group has ever been saved (used by setup). */
export async function settingRowExists(key: SettingsKey) {
	const rows = await db().select({ key: schema.setting.key }).from(schema.setting).where(eq(schema.setting.key, key));
	return rows.length > 0;
}
