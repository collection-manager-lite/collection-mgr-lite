/**
 * Backups and restore.
 *
 * - Nightly: a database dump (pg_dump, gzip) into the backups folder at the
 *   hour set in Settings, Backups. Old nightly files are removed after the
 *   number of days set there. Turned on at install.
 * - Back up now: the same database dump, on request.
 * - Full backup: a zip streamed to the Admin's browser with the database dump,
 *   every media file and any website template overrides.
 * - Restore: the app only writes a request file and restarts. The container
 *   start up script (docker/cml-restore) does the restore while nothing is
 *   using the database, after taking a safety dump of the current data.
 */
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, open, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import type { Readable } from 'node:stream';
import { audit } from './audit';
import { config } from './env';
import { getSetting } from './settings';

export const REQUEST_FILE = 'restore-request.json';
export const RESULT_FILE = 'restore-result.json';
/** Names the app will offer, download or restore. Anything else in the folder is ignored. */
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,150}\.(zip|sql\.gz)$/;

export type BackupKind = 'nightly' | 'manual' | 'before-upgrade' | 'before-restore' | 'uploaded' | 'full' | 'other';

export interface BackupFile {
	name: string;
	kind: BackupKind;
	size: number;
	createdAt: Date;
	/** Full backups (zip) also hold media; database dumps (.sql.gz) do not. */
	full: boolean;
}

/** Thrown when a backup action cannot go ahead; routes show its message to the person. */
export class BackupError extends Error {}

function kindOf(name: string): BackupKind {
	if (name.startsWith('nightly-')) return 'nightly';
	if (name.startsWith('manual-')) return 'manual';
	if (name.startsWith('before-restore-')) return 'before-restore';
	if (name.startsWith('before-')) return 'before-upgrade';
	if (name.startsWith('uploaded-')) return 'uploaded';
	if (name.startsWith('backup-')) return 'full';
	return 'other';
}

/** True for a file name the app itself would give a backup (no paths), so a request cannot reach other files. */
export function isBackupName(name: string) {
	return NAME.test(name) && !name.includes('..');
}

function stamp(d = new Date()) {
	const p = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Backup files in the backup folder, newest first. */
export async function listBackups(): Promise<BackupFile[]> {
	const dir = config.backupDir;
	if (!existsSync(dir)) return [];
	const out: BackupFile[] = [];
	for (const e of await readdir(dir, { withFileTypes: true })) {
		if (!e.isFile() || !isBackupName(e.name)) continue;
		const s = await stat(join(dir, e.name));
		out.push({ name: e.name, kind: kindOf(e.name), size: s.size, createdAt: s.mtime, full: e.name.endsWith('.zip') });
	}
	return out.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

/** The full path of a backup file, or null when the name is not a backup name or the file is gone. */
export function backupPath(name: string): string | null {
	if (!isBackupName(name)) return null;
	const full = join(config.backupDir, name);
	return existsSync(full) ? full : null;
}

/** Start pg_dump; its stdout is the plain SQL dump. */
function pgDump(): { stdout: Readable; done: Promise<void> } {
	const child = spawn('pg_dump', ['--dbname', config.backupDatabaseUrl], { stdio: ['ignore', 'pipe', 'pipe'] });
	let err = '';
	child.stderr.on('data', (c: Buffer) => (err = (err + c.toString()).slice(-2000)));
	const done = new Promise<void>((resolve, reject) => {
		child.on('error', (e) => reject(new BackupError(`Could not run pg_dump: ${e.message}`)));
		child.on('close', (code) => (code === 0 ? resolve() : reject(new BackupError(`pg_dump failed: ${err.trim() || `exit ${code}`}`))));
	});
	return { stdout: child.stdout, done };
}

let running: Promise<BackupFile> | null = null;

/** Dump the database into the backups folder as <kind>-<date>.sql.gz. */
export async function databaseBackup(kind: 'nightly' | 'manual', userId: string | null): Promise<BackupFile> {
	if (running) throw new BackupError('A backup is already running. Try again in a minute.');
	running = (async () => {
		await mkdir(config.backupDir, { recursive: true });
		const name = `${kind}-${stamp()}.sql.gz`;
		const final = join(config.backupDir, name);
		const part = `${final}.part`;
		try {
			const dump = pgDump();
			await Promise.all([pipeline(dump.stdout, createGzip(), createWriteStream(part)), dump.done]);
			await rename(part, final);
		} catch (e) {
			await unlink(part).catch(() => {});
			throw e;
		}
		const s = await stat(final);
		await audit({ userId, table: 'backup', recordId: name, action: kind === 'nightly' ? 'nightly' : 'create', note: `${s.size} bytes` });
		return { name, kind, size: s.size, createdAt: s.mtime, full: false };
	})();
	try {
		return await running;
	} finally {
		running = null;
	}
}

/** Remove nightly backups older than the setting. Other backups are only removed by people. */
export async function pruneNightly(now = new Date()) {
	const { keepDays } = await getSetting('backups');
	const cutoff = now.getTime() - keepDays * 86_400_000;
	for (const f of await listBackups()) {
		if (f.kind === 'nightly' && f.createdAt.getTime() < cutoff) await unlink(join(config.backupDir, f.name)).catch(() => {});
	}
}

// ---------------------------------------------------------------------------
// Nightly schedule
// ---------------------------------------------------------------------------

let ticker: ReturnType<typeof setInterval> | null = null;

/** Start the minute timer that runs the nightly backup at the hour chosen in Settings, Backups. */
export function startNightlyBackups() {
	if (ticker) return;
	ticker = setInterval(() => void nightlyTick().catch((e) => console.error('[backup] nightly:', e.message)), 60_000);
	ticker.unref?.();
}

/**
 * Run the nightly backup if it is on, it is the chosen hour in the Regional time zone, and none ran in the last 2 hours. Old nightly backups are then pruned.
 */
export async function nightlyTick(now = new Date()) {
	const [backups, regional] = await Promise.all([getSetting('backups'), getSetting('regional')]);
	if (!backups.nightly) return;
	const hour = Number(new Intl.DateTimeFormat('en-AU', { hour: 'numeric', hourCycle: 'h23', timeZone: regional.timeZone }).format(now));
	if (hour !== backups.hour) return;
	// Once a night: skip if a nightly backup was made in the last 2 hours.
	const recent = (await listBackups()).find((f) => f.kind === 'nightly' && now.getTime() - f.createdAt.getTime() < 2 * 3600_000);
	if (recent) return;
	const f = await databaseBackup('nightly', null);
	console.log(`[backup] nightly backup written: ${f.name}`);
	await pruneNightly(now);
}

// ---------------------------------------------------------------------------
// Full backup (zip, streamed)
// ---------------------------------------------------------------------------

async function addFolder(zip: import('yazl').ZipFile, root: string, prefix: string) {
	if (!existsSync(root)) return 0;
	let n = 0;
	for (const e of await readdir(root, { withFileTypes: true, recursive: true })) {
		if (!e.isFile()) continue;
		const full = join(e.parentPath, e.name);
		// Media files are already compressed; storing them keeps the backup fast.
		zip.addFile(full, `${prefix}/${relative(root, full).split(sep).join('/')}`, { compress: false });
		n++;
	}
	return n;
}

/**
 * Marks full backups made by this installation. A restore puts back site template overrides
 * (which are code run at each publish) only from a backup with this mark, so an uploaded zip
 * from elsewhere cannot bring in code (security review M2, the Team, 5 December 2026).
 * docker/cml-restore works out the same value from the same secret.
 */
export function backupInstallId(secret = config.authSecret): string {
	return createHmac('sha256', secret).update('cml-backup-install').digest('hex').slice(0, 32);
}

/**
 * A full backup as a zip stream (database dump, media and template overrides), streamed to the browser and never stored.
 */
export async function fullBackupStream(userId: string): Promise<{ stream: ReadableStream; filename: string }> {
	const { ZipFile } = await import('yazl');
	const zip = new ZipFile();
	const filename = `backup-${stamp()}.zip`;
	const dump = pgDump();
	const gz = dump.stdout.pipe(createGzip());
	zip.addReadStream(gz, 'database.sql.gz');
	const mediaFiles = await addFolder(zip, config.mediaDir, 'media');
	const templateFiles = await addFolder(zip, config.siteTemplatesDir, 'site-templates');
	const manifest = {
		app: 'Collection Manager Lite',
		appVersion: config.appVersion,
		createdAt: new Date().toISOString(),
		installId: backupInstallId(),
		contents: { database: 'database.sql.gz', mediaFiles, templateFiles }
	};
	zip.addBuffer(Buffer.from(JSON.stringify(manifest, null, 2)), 'manifest.json');
	zip.end();
	const node = zip.outputStream as unknown as Readable;
	let failed: Error | null = null;
	dump.done.catch((e: Error) => {
		failed = e;
		console.error('[backup] full backup:', e.message);
		node.destroy(e);
	});
	await audit({ userId, table: 'backup', recordId: filename, action: 'download', note: `${mediaFiles} media files` });
	const stream = new ReadableStream({
		start(controller) {
			node.on('data', (c: Buffer) => {
				controller.enqueue(new Uint8Array(c));
				if ((controller.desiredSize ?? 1) <= 0) node.pause();
			});
			node.on('end', () => controller.close());
			node.on('error', (e: Error) => controller.error(failed ?? e));
		},
		pull() {
			node.resume();
		},
		cancel() {
			node.destroy();
		}
	});
	return { stream, filename };
}

// ---------------------------------------------------------------------------
// Upload and restore
// ---------------------------------------------------------------------------

interface Manifest {
	appVersion?: string;
	createdAt?: string;
}

/** Read manifest.json from a full backup and check it holds a database dump. */
export async function readZipManifest(path: string): Promise<Manifest> {
	const yauzl = await import('yauzl');
	const zip = await new Promise<import('yauzl').ZipFile>((res, rej) => yauzl.open(path, { lazyEntries: true }, (e, z) => (e || !z ? rej(e) : res(z))));
	try {
		let manifest: Manifest | null = null;
		let hasDb = false;
		await new Promise<void>((resolve, reject) => {
			zip.on('entry', (entry: import('yauzl').Entry) => {
				if (entry.fileName === 'database.sql.gz') hasDb = true;
				if (entry.fileName !== 'manifest.json') return zip.readEntry();
				zip.openReadStream(entry, (err, s) => {
					if (err || !s) return reject(err);
					const chunks: Buffer[] = [];
					s.on('data', (c: Buffer) => chunks.push(c));
					s.on('end', () => {
						try {
							manifest = JSON.parse(Buffer.concat(chunks).toString('utf8'));
						} catch {
							manifest = null;
						}
						zip.readEntry();
					});
				});
			});
			zip.on('end', () => resolve());
			zip.on('error', reject);
			zip.readEntry();
		});
		if (!manifest || !hasDb) throw new BackupError('This zip is not a Collection Manager Lite backup (no manifest.json or database.sql.gz).');
		return manifest;
	} catch (e) {
		if (e instanceof BackupError) throw e;
		throw new BackupError('The zip file could not be read. It may be damaged or incomplete.');
	} finally {
		zip.close();
	}
}

/** Compare dotted versions; a newer backup than the app cannot be restored. */
export function newerThan(a: string, b: string) {
	const pa = a.split(/[.-]/).map((x) => Number(x) || 0);
	const pb = b.split(/[.-]/).map((x) => Number(x) || 0);
	for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
		if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
	}
	return false;
}

/** Save an uploaded backup file (.zip or .sql.gz) to the backup folder so it can be restored. */
export async function saveUpload(file: File, userId: string): Promise<BackupFile> {
	const lower = file.name.toLowerCase();
	const ext = lower.endsWith('.sql.gz') ? 'sql.gz' : lower.endsWith('.zip') ? 'zip' : null;
	if (!ext) throw new BackupError('Choose a backup file ending in .zip (full backup) or .sql.gz (database only).');
	await mkdir(config.backupDir, { recursive: true });
	const base = lower.replace(/\.(zip|sql\.gz)$/, '').replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'file';
	const name = `uploaded-${stamp()}-${base}.${ext}`;
	const full = join(config.backupDir, name);
	await writeFile(full, new Uint8Array(await file.arrayBuffer()));
	try {
		if (ext === 'zip') await checkRestorable(full);
		else await checkGzip(full);
	} catch (e) {
		await unlink(full).catch(() => {});
		throw e;
	}
	await audit({ userId, table: 'backup', recordId: name, action: 'upload', note: `${file.size} bytes` });
	const s = await stat(full);
	return { name, kind: 'uploaded', size: s.size, createdAt: s.mtime, full: ext === 'zip' };
}

async function checkGzip(path: string) {
	const handle = await open(path, 'r');
	const fh = Buffer.alloc(2);
	await handle.read(fh, 0, 2, 0).finally(() => handle.close());
	if (fh[0] !== 0x1f || fh[1] !== 0x8b) throw new BackupError('This .sql.gz file is not gzip compressed, so it is not a database backup.');
}

async function checkRestorable(path: string) {
	if (path.endsWith('.zip')) {
		const m = await readZipManifest(path);
		if (m.appVersion && config.appVersion !== 'development' && newerThan(m.appVersion, config.appVersion)) {
			throw new BackupError(`This backup was made by version ${m.appVersion}, which is newer than this app (${config.appVersion}). Upgrade the app first.`);
		}
	} else {
		await checkGzip(path);
	}
}

export interface RestoreRequest {
	file: string;
	requestedBy: string;
	requestedAt: string;
}

/** The restore waiting for the next restart, or null. */
export async function pendingRestore(): Promise<RestoreRequest | null> {
	try {
		return JSON.parse(await readFile(join(config.backupDir, REQUEST_FILE), 'utf8'));
	} catch {
		return null;
	}
}

export interface RestoreResult {
	ok: boolean;
	file: string;
	finishedAt: string;
	message: string;
	safetyBackup?: string;
}

/** The result of the last restore, written by the container start up script, or null. */
export async function lastRestoreResult(): Promise<RestoreResult | null> {
	try {
		return JSON.parse(await readFile(join(config.backupDir, RESULT_FILE), 'utf8'));
	} catch {
		return null;
	}
}

/**
 * Ask for a restore. The request is written to the backups folder and the app
 * stops; the container restarts it, and the start up script restores before
 * anything else runs.
 */
export async function requestRestore(name: string, user: { id: string; email: string }) {
	if (!config.restoreEnabled) throw new BackupError('Restore runs inside the Docker container only. See Help for restoring by hand.');
	const path = backupPath(name);
	if (!path) throw new BackupError('That backup file was not found.');
	await checkRestorable(path);
	const req: RestoreRequest = { file: name, requestedBy: user.email, requestedAt: new Date().toISOString() };
	await audit({ userId: user.id, table: 'backup', recordId: name, action: 'restore', note: 'Restore requested; the app restarts to run it.' });
	await writeFile(join(config.backupDir, REQUEST_FILE), JSON.stringify(req));
	// Give the response time to reach the browser, then stop gracefully.
	setTimeout(() => process.kill(process.pid, 'SIGTERM'), 1500).unref?.();
}

/**
 * Delete a backup file. Backups are files, not records, so this is a real delete; it is recorded in the change history.
 */
export async function deleteBackup(name: string, userId: string) {
	const path = backupPath(name);
	if (!path) throw new BackupError('That backup file was not found.');
	await unlink(path);
	await audit({ userId, table: 'backup', recordId: name, action: 'delete' });
}

/** A read stream for a backup file, or null when it is not found. */
export function readBackup(name: string) {
	const path = backupPath(name);
	return path ? createReadStream(path) : null;
}
