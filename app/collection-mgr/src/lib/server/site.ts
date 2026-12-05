/**
 * Publishing the public website.
 *
 * "Publish website" queues a background build:
 *   1. read the public view into a snapshot (site-data.ts),
 *   2. copy the shipped Astro project (plus any overrides from
 *      /data/site-templates) into a work folder and write the snapshot and
 *      branding into it,
 *   3. run `astro build` into a new folder under /data/site/builds,
 *   4. copy only the Public image sizes and logos in, then index it with Pagefind,
 *   5. switch over in one step: the `current` link points at the new build and
 *      the old one becomes `previous`, kept for one click rollback.
 *
 * Caddy serves /data/site/live. That link exists only while the Public
 * website switch is on, so switching the website off takes it down at once
 * and switching it on again brings back the last build.
 */
import { and, count, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { spawn } from 'node:child_process';
import { createReadStream, existsSync } from 'node:fs';
import { copyFile, cp, link as hardLink, lstat, mkdir, readdir, readFile, readlink, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { audit } from './audit';
import { db, schema } from './db';
import { config } from './env';
import { enqueue, QUEUE_PUBLISH, registerHandler } from './jobs';
import { mediaPath } from './media';
import { getSetting, saveSetting } from './settings';
import { buildSnapshot, type SiteSnapshot } from './site-data';

const b = schema.siteBuild;
/** Thrown when a publish action cannot go ahead; routes show its message to the person. */
export class SiteRuleError extends Error {}

/** Tables whose changes can alter the website. */
const SITE_TABLES = ['object', 'media', 'story', 'attachment', 'collection_group', 'rights', 'location', 'lookup'];
const SITE_SETTINGS = ['branding', 'website', 'customFields', 'licensing', 'regional', 'mediaSizes'];

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------

const siteDir = () => resolve(config.siteDir);
const buildsDir = () => join(siteDir(), 'builds');
const workRoot = () => join(siteDir(), 'work');
const link = (name: 'current' | 'previous' | 'live') => join(siteDir(), name);

/** The shipped Astro project: WEBSITE_DIR, or ../website next to the app. */
function websiteDir(): string {
	if (config.websiteDir) return resolve(config.websiteDir);
	const candidates = [resolve(process.cwd(), '../website'), resolve(dirname(fileURLToPath(import.meta.url)), '../../../../website')];
	const found = candidates.find((c) => existsSync(join(c, 'astro.config.mjs')));
	if (!found) throw new Error('The website templates were not found. Set WEBSITE_DIR.');
	return found;
}

/** Folder of a finished build, or null when it is missing on disk. */
export function buildPath(folder: string | null): string | null {
	if (!folder || !/^[\w-]+$/.test(folder)) return null;
	const p = join(buildsDir(), folder);
	return existsSync(p) ? p : null;
}

/** Point a link at a target in one step (write a temporary link, then rename it over the old one). */
async function setLink(name: 'current' | 'previous' | 'live', folder: string | null) {
	const path = link(name);
	if (!folder) {
		await rm(path, { force: true });
		return;
	}
	const tmp = `${path}.tmp-${process.pid}-${Date.now()}`;
	await symlink(join('builds', folder), tmp);
	await rename(tmp, path);
}

async function linkTarget(name: 'current' | 'previous' | 'live'): Promise<string | null> {
	try {
		const st = await lstat(link(name));
		if (!st.isSymbolicLink()) return null;
		return (await readlink(link(name))).split(sep).pop() ?? null;
	} catch {
		return null;
	}
}

// ---------------------------------------------------------------------------
// Status for the staff app
// ---------------------------------------------------------------------------

/** What the Website page shows: switches, the current and previous build, recent builds and unpublished changes. */
export async function siteStatus() {
	const [features, state] = await Promise.all([getSetting('features'), getSetting('site')]);
	const recent = await db()
		.select({
			id: b.id,
			status: b.status,
			trigger: b.trigger,
			folder: b.folder,
			queuedAt: b.queuedAt,
			startedAt: b.startedAt,
			finishedAt: b.finishedAt,
			objectCount: b.objectCount,
			imageCount: b.imageCount,
			pageCount: b.pageCount,
			sizeBytes: b.sizeBytes,
			error: b.error,
			startedBy: sql<string | null>`(SELECT first_name || ' ' || last_name FROM "user" u WHERE u.id = ${b.startedBy})`
		})
		.from(b)
		.orderBy(desc(b.id))
		.limit(10);
	const current = recent.find((r) => r.id === state.currentBuildId) ?? (state.currentBuildId ? await buildById(state.currentBuildId) : null);
	const previous = state.previousBuildId ? (recent.find((r) => r.id === state.previousBuildId) ?? (await buildById(state.previousBuildId))) : null;
	const active = recent.find((r) => r.status === 'queued' || r.status === 'running') ?? null;
	return {
		websiteOn: features.publicWebsite,
		downloadOn: features.builtSiteDownload,
		autoPublish: features.autoPublish,
		current: current && buildPath(current.folder) ? current : null,
		previous: previous && buildPath(previous.folder) ? previous : null,
		active,
		recent,
		changes: await changesSincePublish(),
		live: features.publicWebsite && !!(await linkTarget('live'))
	};
}

async function buildById(id: number) {
	const [row] = await db().select().from(b).where(eq(b.id, id));
	return row ? { ...row, startedBy: null as string | null } : null;
}

/** Number of changes (to records or settings that can affect the website) since the live build started. */
export async function changesSincePublish(): Promise<number> {
	const state = await getSetting('site');
	if (!state.currentBuildId) {
		// Never published: everything Public counts as waiting.
		const [{ n }] = (await db().execute(sql`SELECT count(*)::int AS n FROM public_object`)) as unknown as { n: number }[];
		return n;
	}
	const [cur] = await db().select({ startedAt: b.startedAt }).from(b).where(eq(b.id, state.currentBuildId));
	if (!cur?.startedAt) return 0;
	const al = schema.auditLog;
	const [row] = await db()
		.select({ n: count() })
		.from(al)
		.where(
			and(
				gt(al.at, cur.startedAt),
				sql`(${inArray(al.tableName, SITE_TABLES)} OR (${al.tableName} = 'setting' AND ${inArray(al.recordId, SITE_SETTINGS)}))`
			)
		);
	return row?.n ?? 0;
}

/** When the last change that can affect the website happened. */
async function lastChangeAt(): Promise<Date | null> {
	const al = schema.auditLog;
	const [row] = await db()
		.select({ at: sql<Date | null>`max(${al.at})` })
		.from(al)
		.where(sql`(${inArray(al.tableName, SITE_TABLES)} OR (${al.tableName} = 'setting' AND ${inArray(al.recordId, SITE_SETTINGS)}))`);
	return row?.at ? new Date(row.at) : null;
}

// ---------------------------------------------------------------------------
// Publish
// ---------------------------------------------------------------------------

/** Queue a build. Returns the build id. Only one build runs at a time. */
export async function requestPublish(userId: string | null, trigger: 'manual' | 'auto' = 'manual'): Promise<number> {
	const [busy] = await db()
		.select({ id: b.id })
		.from(b)
		.where(inArray(b.status, ['queued', 'running']))
		.limit(1);
	if (busy) throw new SiteRuleError('The website is already being published. Wait for it to finish.');
	const [row] = await db().insert(b).values({ status: 'queued', trigger, startedBy: userId }).returning({ id: b.id });
	await audit({ userId, table: 'site_build', recordId: row.id, action: 'publish', note: trigger === 'auto' ? 'Auto publish' : null });
	const queued = await enqueue(QUEUE_PUBLISH, { buildId: row.id }, 'site-publish').catch(() => false);
	if (!queued) void runBuild(row.id).catch((e) => console.error('[publish]', e));
	return row.id;
}

registerHandler(QUEUE_PUBLISH, ({ buildId }: { buildId: number }) => runBuild(buildId));

function run(cmd: string, args: string[], opts: { cwd: string; env: Record<string, string> }, log: string[]): Promise<void> {
	return new Promise((ok, fail) => {
		// Only what the builder needs: template overrides are code, so they never see the app's
		// secrets (security review L7, the Team, 5 December 2026).
		const keep = ['PATH', 'HOME', 'LANG', 'LC_ALL', 'TZ', 'TMPDIR', 'NODE_EXTRA_CA_CERTS', 'NODE_OPTIONS'];
		const base = Object.fromEntries(keep.filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]!]));
		const child = spawn(cmd, args, { cwd: opts.cwd, env: { ...base, ...opts.env }, stdio: ['ignore', 'pipe', 'pipe'] });
		const add = (d: Buffer) => {
			for (const line of d.toString().split('\n')) if (line.trim()) log.push(line.replace(/\x1b\[[0-9;]*m/g, ''));
			if (log.length > 400) log.splice(0, log.length - 400);
		};
		child.stdout.on('data', add);
		child.stderr.on('data', add);
		const timer = setTimeout(() => child.kill('SIGKILL'), 30 * 60 * 1000);
		child.on('error', (e) => (clearTimeout(timer), fail(e)));
		child.on('close', (code) => (clearTimeout(timer), code === 0 ? ok() : fail(new Error(`The site builder stopped with code ${code}.`))));
	});
}

async function dirStats(dir: string): Promise<{ pages: number; bytes: number }> {
	let pages = 0;
	let bytes = 0;
	for (const e of await readdir(dir, { withFileTypes: true, recursive: true })) {
		if (!e.isFile()) continue;
		const p = join(e.parentPath, e.name);
		bytes += (await stat(p)).size;
		if (e.name.endsWith('.html')) pages++;
	}
	return { pages, bytes };
}

/**
 * Build the website (the job handler): snapshot, Astro build, media, Pagefind, then switch `current`. See ADR 0004.
 */
export async function runBuild(buildId: number) {
	const [row] = await db().select().from(b).where(eq(b.id, buildId));
	if (!row || row.status !== 'queued') return;
	const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-');
	const folder = `${stamp}-b${buildId}`;
	const work = join(workRoot(), folder);
	const out = join(buildsDir(), folder);
	const log: string[] = [];
	await db().update(b).set({ status: 'running', startedAt: new Date(), folder }).where(eq(b.id, buildId));
	try {
		const src = websiteDir();
		const require = createRequire(join(src, 'package.json'));
		const astroDir = dirname(require.resolve('astro/package.json'));
		const nodeModules = dirname(astroDir);

		// 1. Snapshot from the public view.
		log.push('Reading Public records');
		const { snapshot, files } = await buildSnapshot();
		log.push(`${snapshot.objects.length} objects, ${snapshot.groups.length} collections`);

		// 2. Work folder: shipped templates, then overrides, then data.
		await rm(work, { recursive: true, force: true });
		await mkdir(work, { recursive: true });
		for (const name of ['src', 'public', 'astro.config.mjs', 'package.json']) {
			if (existsSync(join(src, name))) await cp(join(src, name), join(work, name), { recursive: true });
		}
		if (existsSync(config.siteTemplatesDir) && (await readdir(config.siteTemplatesDir)).length) {
			log.push('Applying template overrides from the site templates folder');
			await cp(config.siteTemplatesDir, join(work, 'src'), { recursive: true, force: true });
		}
		await symlink(nodeModules, join(work, 'node_modules'));
		await writeFile(join(work, 'site-data.json'), JSON.stringify(snapshot));
		// Kept next to the builds (never served) to help when checking what the last publish contained.
		await writeFile(join(siteDir(), 'last-site-data.json'), JSON.stringify(snapshot, null, 1));

		// 3. Astro build.
		log.push('Building pages');
		await mkdir(buildsDir(), { recursive: true });
		await run(
			process.execPath,
			[join(astroDir, 'bin', 'astro.mjs'), 'build', '--silent'],
			{
				cwd: work,
				env: {
					SITE_DATA_FILE: join(work, 'site-data.json'),
					SITE_OUT_DIR: out,
					SITE_CACHE_DIR: join(work, '.cache'),
					ASTRO_TELEMETRY_DISABLED: '1',
					NODE_ENV: 'production'
				}
			},
			log
		);

		// 4. Public image sizes and logos only, then a favicon and the search index.
		log.push(`Copying ${files.length} image files`);
		for (const f of files) {
			const dest = join(out, f.to);
			await mkdir(dirname(dest), { recursive: true });
			// A hard link costs no extra disk; media files are never changed in place (new sizes are written and renamed).
			// Falls back to a copy when the site and media folders are on different disks.
			await hardLink(mediaPath(f.from), dest)
				.catch(() => copyFile(mediaPath(f.from), dest))
				.catch((e) => log.push(`Skipped a missing file: ${f.from} (${(e as NodeJS.ErrnoException).code ?? e})`));
		}
		const logo = snapshot.site.logoLight;
		if (logo && !logo.endsWith('.svg')) {
			await sharp(join(out, logo.slice(1)))
				.resize(64, 64, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
				.png()
				.toFile(join(out, 'favicon.png'))
				.catch(() => {});
		}
		log.push('Indexing for search');
		const pagefind = await import('pagefind');
		const { index } = await pagefind.createIndex({});
		if (!index) throw new Error('The search index could not be created.');
		await index.addDirectory({ path: out });
		await index.writeFiles({ outputPath: join(out, 'pagefind') });
		// A second, smaller index for searching and filtering the Objects list a page at a time.
		log.push('Indexing objects for browsing');
		const { index: browse } = await pagefind.createIndex({});
		if (!browse) throw new Error('The objects index could not be created.');
		for (const r of browseRecords(snapshot)) await browse.addCustomRecord(r);
		await browse.writeFiles({ outputPath: join(out, 'pagefind-objects') });
		// A third for searching and filtering the Stories list.
		log.push('Indexing stories for browsing');
		const { index: tales } = await pagefind.createIndex({});
		if (!tales) throw new Error('The stories index could not be created.');
		for (const r of storyRecords(snapshot)) await tales.addCustomRecord(r);
		await tales.writeFiles({ outputPath: join(out, 'pagefind-stories') });
		await pagefind.close();

		// 5. Switch over.
		const { pages, bytes } = await dirStats(out);
		await goLive(buildId, folder);
		await db()
			.update(b)
			.set({
				status: 'succeeded',
				finishedAt: new Date(),
				objectCount: snapshot.objects.length,
				imageCount: snapshot.objects.reduce((t, o) => t + o.images.length, 0),
				pageCount: pages,
				sizeBytes: bytes,
				log: log.join('\n').slice(-20000)
			})
			.where(eq(b.id, buildId));
		log.push('Published');
	} catch (err) {
		const message = (err as Error).message || String(err);
		console.error('[publish] build', buildId, 'failed:', message);
		await rm(out, { recursive: true, force: true }).catch(() => {});
		await db()
			.update(b)
			.set({ status: 'failed', finishedAt: new Date(), error: message.slice(0, 1000), log: log.join('\n').slice(-20000) })
			.where(eq(b.id, buildId));
	} finally {
		await rm(work, { recursive: true, force: true }).catch(() => {});
		await tidyBuilds().catch(() => {});
	}
}

/**
 * Records for the Objects list browse index: what the website's search box and
 * filters match on, plus what a result card shows. Built from the snapshot, so
 * it holds only Public data.
 */
export function browseRecords(snapshot: SiteSnapshot) {
	const thisYear = new Date().getFullYear();
	return snapshot.objects.map((o) => {
		const img = o.images[0] ?? null;
		const from = o.yearFrom ?? o.yearTo;
		const to = o.yearTo ?? o.yearFrom;
		const years: string[] = [];
		// Every year the object may have been made in, capped so open ranges stay small.
		if (from !== null && to !== null) for (let y = Math.max(from, to - 500); y <= Math.min(to, thisYear + 1); y++) years.push(String(y));
		const filters: Record<string, string[]> = { year: years, material: o.materials, subject: o.tags };
		if (o.objectType) filters.type = [o.objectType];
		if (o.maker) filters.maker = [o.maker];
		if (o.group) filters.collection = [String(o.group)];
		if (o.onDisplayAt) filters.display = ['1'];
		const meta: Record<string, string> = {
			title: o.title,
			line: [o.maker, o.dateMade].filter(Boolean).join(', ') || o.objectType || o.accessionNumber || o.number,
			number: o.number,
			type: o.objectType ?? '',
			made: [o.maker, o.dateMade].filter(Boolean).join(', ')
		};
		if (img) (meta.thumb = img.thumb), (meta.alt = img.alt);
		return {
			url: `/objects/${encodeURIComponent(o.number)}/`,
			language: 'en',
			content: [o.title, o.number, o.accessionNumber, o.maker, o.objectType, ...o.materials, ...o.tags].filter(Boolean).join(' '),
			meta,
			filters,
			sort: { order: o.sortKey }
		};
	});
}

/** Markdown to plain text, for search and summaries. */
export function storyPlainText(md: string) {
	return md
		.replace(/^#+\s*/gm, '')
		.replace(/^>\s?/gm, '')
		.replace(/^\s*([-*+]|\d+\.)\s+/gm, '')
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/[*_`]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * Records for the Stories browse index: one per published story, in the order
 * the Stories pages list them (the objects' catalogue order, as in the site's allStories), so
 * a search with no words can list them a page at a time.
 */
export function storyRecords(snapshot: SiteSnapshot) {
	const all = snapshot.objects.flatMap((o) => o.stories.map((st) => ({ o, st })));
	return all.map(({ o, st }, i) => {
		const img = (st.imageId ? o.images.find((x) => x.id === st.imageId) : null) ?? o.images[0] ?? null;
		const text = storyPlainText(st.body);
		const filters: Record<string, string[]> = {};
		if (o.objectType) filters.type = [o.objectType];
		if (o.group) filters.collection = [String(o.group)];
		const meta: Record<string, string> = {
			title: st.title,
			about: o.title,
			teller: st.storyteller ?? '',
			excerpt: text.length > 200 ? `${text.slice(0, 199).replace(/\s+\S*$/, '')}...` : text
		};
		if (img) meta.thumb = img.thumb;
		return {
			url: `/objects/${encodeURIComponent(o.number)}/#story-${st.id}`,
			language: 'en',
			content: [st.title, st.storyteller, o.title, o.number, o.accessionNumber, text].filter(Boolean).join(' '),
			meta,
			filters,
			sort: { order: String(i).padStart(7, '0') }
		};
	});
}

/** Make a finished build current; the old current becomes previous. */
async function goLive(buildId: number, folder: string) {
	const state = await getSetting('site');
	const prevId = state.currentBuildId && state.currentBuildId !== buildId ? state.currentBuildId : state.previousBuildId;
	if (prevId) {
		const [prev] = await db().select({ folder: b.folder }).from(b).where(eq(b.id, prevId));
		await setLink('previous', buildPath(prev?.folder ?? null) ? prev!.folder : null);
	}
	await setLink('current', folder);
	await saveSetting('site', { currentBuildId: buildId, previousBuildId: prevId ?? null, lastPublishedAt: new Date().toISOString() }, null, { audit: false });
	await syncLiveLink();
}

/** Go back to the previous build in one step (and the current one becomes previous). */
export async function rollback(userId: string) {
	const state = await getSetting('site');
	if (!state.previousBuildId) throw new SiteRuleError('There is no earlier version to go back to.');
	const [prev] = await db().select().from(b).where(eq(b.id, state.previousBuildId));
	if (!prev || !buildPath(prev.folder)) throw new SiteRuleError('The earlier version is no longer on disk.');
	const [cur] = state.currentBuildId ? await db().select().from(b).where(eq(b.id, state.currentBuildId)) : [];
	await setLink('current', prev.folder);
	await setLink('previous', cur && buildPath(cur.folder) ? cur.folder : null);
	await saveSetting('site', { currentBuildId: prev.id, previousBuildId: cur?.id ?? null }, null, { audit: false });
	await syncLiveLink();
	await audit({ userId, table: 'site_build', recordId: prev.id, action: 'rollback', note: cur ? `Replaced build ${cur.id}` : null });
}

/** The live link follows the Public website switch: present only while it is on. */
export async function syncLiveLink() {
	const [features, state] = await Promise.all([getSetting('features'), getSetting('site')]);
	let folder: string | null = null;
	if (features.publicWebsite && state.currentBuildId) {
		const [cur] = await db().select({ folder: b.folder }).from(b).where(eq(b.id, state.currentBuildId));
		folder = buildPath(cur?.folder ?? null) ? cur!.folder : null;
	}
	await mkdir(siteDir(), { recursive: true });
	await setLink('live', folder);
}

/** Keep only the current and previous builds on disk, and clear stale work folders. */
async function tidyBuilds() {
	const keep = new Set([await linkTarget('current'), await linkTarget('previous')].filter(Boolean));
	const running = await db().select({ folder: b.folder }).from(b).where(eq(b.status, 'running'));
	for (const r of running) if (r.folder) keep.add(r.folder);
	if (existsSync(buildsDir())) {
		for (const name of await readdir(buildsDir())) if (!keep.has(name)) await rm(join(buildsDir(), name), { recursive: true, force: true });
	}
	if (existsSync(workRoot())) {
		for (const name of await readdir(workRoot())) if (!keep.has(name)) await rm(join(workRoot(), name), { recursive: true, force: true });
	}
}

/** On start up: builds cut off by a restart are marked failed, and the live link is checked. */
export async function recoverSite() {
	await db()
		.update(b)
		.set({ status: 'failed', finishedAt: new Date(), error: 'Stopped because the app restarted. Publish again.' })
		.where(inArray(b.status, ['running']));
	const queued = await db().select({ id: b.id }).from(b).where(eq(b.status, 'queued'));
	for (const q of queued) {
		const sent = await enqueue(QUEUE_PUBLISH, { buildId: q.id }, 'site-publish').catch(() => false);
		if (!sent) void runBuild(q.id).catch(() => {});
	}
	await syncLiveLink().catch((e) => console.error('[publish] live link:', e.message));
	await tidyBuilds().catch(() => {});
}

// ---------------------------------------------------------------------------
// Auto publish (off by default): nightly, or a set time after the last change
// ---------------------------------------------------------------------------

let ticker: ReturnType<typeof setInterval> | null = null;

/** Start the minute timer for auto publish. */
export function startAutoPublish() {
	if (ticker) return;
	ticker = setInterval(() => void autoPublishTick().catch((e) => console.error('[publish] auto:', e.message)), 60_000);
	ticker.unref?.();
}

/**
 * Publish automatically if it is switched on, it is the chosen time, and something changed since the last publish.
 */
export async function autoPublishTick(now = new Date()) {
	const [features, regional] = await Promise.all([getSetting('features'), getSetting('regional')]);
	if (features.autoPublish === 'off') return;
	if ((await changesSincePublish()) === 0) return;
	const [busy] = await db().select({ id: b.id }).from(b).where(inArray(b.status, ['queued', 'running'])).limit(1);
	if (busy) return;
	if (features.autoPublish === 'nightly') {
		const hour = Number(new Intl.DateTimeFormat('en-AU', { hour: 'numeric', hourCycle: 'h23', timeZone: regional.timeZone }).format(now));
		if (hour !== features.autoPublishHour) return;
		// Once per night: skip if an auto build already ran in the last 2 hours.
		const [recent] = await db()
			.select({ id: b.id })
			.from(b)
			.where(and(eq(b.trigger, 'auto'), gt(b.queuedAt, new Date(now.getTime() - 2 * 3600_000))))
			.limit(1);
		if (recent) return;
	} else {
		const last = await lastChangeAt();
		if (!last || now.getTime() - last.getTime() < features.autoPublishDelayMinutes * 60_000) return;
		// Do not retry a failing build every minute: wait for a new change after a failure.
		const [lastBuild] = await db().select({ status: b.status, queuedAt: b.queuedAt }).from(b).orderBy(desc(b.id)).limit(1);
		if (lastBuild?.status === 'failed' && lastBuild.queuedAt > last) return;
	}
	await requestPublish(null, 'auto');
}

// ---------------------------------------------------------------------------
// Files: staff preview and the built site download
// ---------------------------------------------------------------------------

const TYPES: Record<string, string> = {
	html: 'text/html; charset=utf-8',
	css: 'text/css; charset=utf-8',
	js: 'text/javascript; charset=utf-8',
	mjs: 'text/javascript; charset=utf-8',
	json: 'application/json',
	svg: 'image/svg+xml',
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	webp: 'image/webp',
	avif: 'image/avif',
	gif: 'image/gif',
	ico: 'image/x-icon',
	txt: 'text/plain; charset=utf-8',
	xml: 'application/xml',
	wasm: 'application/wasm',
	woff2: 'font/woff2'
};

/** A file from the current build for the staff preview (works while the website is switched off). */
export async function previewFile(path: string, prefix: string): Promise<{ body: Uint8Array | string; type: string } | null> {
	const folder = await linkTarget('current');
	const root = buildPath(folder);
	if (!root) return null;
	let p = resolve(root, '.' + '/' + path);
	if (!p.startsWith(root)) return null;
	try {
		if ((await stat(p)).isDirectory()) p = join(p, 'index.html');
	} catch {
		if (existsSync(p + '.html')) p += '.html';
		else return null;
	}
	if (!existsSync(p)) return null;
	const ext = p.split('.').pop()!.toLowerCase();
	const type = TYPES[ext] ?? 'application/octet-stream';
	const data = await readFile(p);
	if (ext === 'html') {
		// Links in the site start at "/"; point them into the preview instead.
		const html = data.toString('utf8').replace(/(href|src|action|data-base)="\/(?!\/)/g, `$1="${prefix}/`).replace(/srcset="([^"]*)"/g, (_m, v: string) => `srcset="${v.replace(/(^|,\s*)\//g, `$1${prefix}/`)}"`);
		return { body: html, type };
	}
	return { body: new Uint8Array(data), type };
}

/** Stream the current build as a zip file. */
export async function zipCurrentBuild(): Promise<{ stream: ReadableStream; filename: string } | null> {
	const folder = await linkTarget('current');
	const root = buildPath(folder);
	if (!root) return null;
	const { ZipFile } = await import('yazl');
	const zip = new ZipFile();
	for (const e of await readdir(root, { withFileTypes: true, recursive: true })) {
		if (!e.isFile()) continue;
		const full = join(e.parentPath, e.name);
		zip.addReadStream(createReadStream(full), relative(root, full).split(sep).join('/'));
	}
	zip.end();
	const node = zip.outputStream;
	const stream = new ReadableStream({
		start(controller) {
			node.on('data', (c: Buffer) => controller.enqueue(new Uint8Array(c)));
			node.on('end', () => controller.close());
			node.on('error', (e: Error) => controller.error(e));
		}
	});
	return { stream, filename: `website-${folder}.zip` };
}
