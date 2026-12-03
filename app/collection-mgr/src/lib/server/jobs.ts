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

export const QUEUE_DERIVATIVES = 'media-derivatives';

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

type Handler = (data: { mediaId: number }) => Promise<void>;
const handlers: Record<string, Handler> = {};

/** Register the handler for a queue (called once at start up). */
export function registerHandler(queue: string, fn: Handler) {
	handlers[queue] = fn;
}

export async function startJobs(): Promise<PgBoss | null> {
	if (boss) return boss;
	if (starting) return starting;
	starting = (async () => {
		try {
			// The pgboss schema is created by the migration (owned by the app role), so pg-boss never needs database level rights.
			const b = new PgBoss({ ...options(), schema: 'pgboss', max: 3, createSchema: false });
			b.on('error', (err) => console.error('[jobs]', err.message));
			await b.start();
			await b.createQueue(QUEUE_DERIVATIVES, { retryLimit: 3, retryDelay: 30, retryBackoff: true }).catch(() => {});
			await b.work<{ mediaId: number }>(QUEUE_DERIVATIVES, { batchSize: 1 }, async (jobs) => {
				for (const job of jobs) await handlers[QUEUE_DERIVATIVES]?.(job.data);
			});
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

/** Queue a job. Returns false when the queue is not running (the caller can run the work directly). */
export async function enqueue(queue: string, data: { mediaId: number }): Promise<boolean> {
	const b = boss ?? (await startJobs());
	if (!b) return false;
	await b.send(queue, data, { singletonKey: `${queue}:${data.mediaId}` });
	return true;
}

export async function stopJobs() {
	await boss?.stop({ graceful: true, timeout: 5000 }).catch(() => {});
	boss = null;
}
