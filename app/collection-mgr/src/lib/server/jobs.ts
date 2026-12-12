/**
 * Background jobs with pg-boss (queue tables live in the pgboss schema of the
 * same PostgreSQL database, so nothing extra runs in the container).
 *
 * The worker starts with the server. If the queue cannot start, uploads still
 * work: their image sizes wait as "pending" and are picked up by the sweep the
 * next time the queue starts, or by "Make sizes again" on the record page.
 */
import { PgBoss } from 'pg-boss';
import { config } from './env';
import { getSetting } from './settings';

export const QUEUE_DERIVATIVES = 'media-derivatives';
export const QUEUE_PUBLISH = 'site-publish';
export const QUEUE_IMPORT = 'csv-import';
export const QUEUE_ATTACHMENT_PREVIEW = 'attachment-preview';
const QUEUES = [QUEUE_DERIVATIVES, QUEUE_PUBLISH, QUEUE_IMPORT, QUEUE_ATTACHMENT_PREVIEW];
/** Most image workers Settings, Media sizes can ask for. */
const MAX_WORKERS = 8;

let boss: PgBoss | null = null;
let starting: Promise<PgBoss | null> | null = null;

function options() {
	const url = new URL(config.databaseUrl);
	const socket = url.searchParams.get('host');
	if (!socket) return { connectionString: config.databaseUrl };
	return {
		host: socket,
		database: url.pathname.replace(/^\//, ''),
		user: decodeURIComponent(url.username) || undefined,
		password: url.password ? decodeURIComponent(url.password) : undefined
	};
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler = (data: any) => Promise<void>;
const handlers: Record<string, Handler> = {};

/** Register the handler for a queue (called once at start up). */
export function registerHandler(queue: string, fn: Handler) {
	handlers[queue] = fn;
}

/**
 * Start the job queue and its workers, once. Returns null when the queue cannot start, so the app still runs without it.
 */
export async function startJobs(): Promise<PgBoss | null> {
	if (boss) return boss;
	if (starting) return starting;
	starting = (async () => {
		try {
			// The pgboss schema is created by the migration (owned by the app role), so pg-boss never needs database level rights.
			// Every worker polls on its own connection, so the pool covers the most image workers (8), the other
			// queues and pg-boss maintenance. A smaller pool made workers wait out the 10 second connect timeout
			// ("timeout exceeded when trying to connect") once Settings asked for several image workers.
			const b = new PgBoss({ ...options(), schema: 'pgboss', max: MAX_WORKERS + QUEUES.length + 2, createSchema: false });
			b.on('error', (err) => console.error('[jobs]', err.message));
			await b.start();
			for (const q of QUEUES) {
				// Publishing and imports are not retried automatically: a failure is shown to the person, who can run it again.
				const retry = q === QUEUE_DERIVATIVES || q === QUEUE_ATTACHMENT_PREVIEW ? { retryLimit: 3, retryDelay: 30, retryBackoff: true } : { retryLimit: 0 };
				await b.createQueue(q, retry).catch(() => {});
				if (q === QUEUE_DERIVATIVES) continue;
				await b.work(q, { batchSize: 1 }, async (jobs) => {
					for (const job of jobs) await handlers[q]?.(job.data);
				});
			}
			await workDerivatives(b, (await getSetting('mediaSizes')).workers ?? 1);
			boss = b;
			console.log('[jobs] background queue started');
			return b;
		} catch (err) {
			console.error('[jobs] could not start the background queue:', (err as Error).message);
			return null;
		} finally {
			starting = null;
		}
	})();
	return starting;
}

/** Image sizes run on as many workers as Settings, Media sizes asks for. */
async function workDerivatives(b: PgBoss, workers: number) {
	const localConcurrency = Math.min(MAX_WORKERS, Math.max(1, Math.round(workers) || 1));
	await b.work(QUEUE_DERIVATIVES, { batchSize: 1, localConcurrency }, async (jobs) => {
		for (const job of jobs) await handlers[QUEUE_DERIVATIVES]?.(job.data);
	});
}

/** Change how many images are made into sizes at once, without a restart. */
export async function setDerivativeWorkers(workers: number) {
	if (!boss) return;
	await boss.offWork(QUEUE_DERIVATIVES).catch(() => {});
	await workDerivatives(boss, workers);
}

/**
 * True when the image sizes queue has nothing waiting, retrying or running.
 * Used by the stuck image check: media still marked pending while the queue is idle lost their job
 * (for example after it used up its retries) and need queueing again.
 */
export async function derivativeQueueIdle(): Promise<boolean> {
	if (!boss) return false;
	const q = await boss.getQueue(QUEUE_DERIVATIVES);
	return !!q && q.queuedCount + q.activeCount === 0;
}

/** Queue a job. Returns false when the queue is not running (the caller can run the work directly). */
export async function enqueue(queue: string, data: Record<string, unknown>, key?: string): Promise<boolean> {
	const b = boss ?? (await startJobs());
	if (!b) return false;
	const singletonKey = key ?? `${queue}:${Object.values(data).join(':')}`;
	await b.send(queue, data, { singletonKey });
	return true;
}

/** Stop the job queue, letting running jobs finish for up to 5 seconds. */
export async function stopJobs() {
	await boss?.stop({ graceful: true, timeout: 5000 }).catch(() => {});
	boss = null;
}
