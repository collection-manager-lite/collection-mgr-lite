<script lang="ts">
	import { page } from '$app/state';
	import { cameraAvailable, getReader } from '#lib/barcode-reader.ts';
	import { HelpButton } from '#lib/components/help/index.ts';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Tabs from '#lib/components/ui/tabs/index.ts';
	import type { CompactItem } from '#lib/server/stocktake.ts';
	import {
		clockIsOff,
		clockOffsetMs as offsetFrom,
		correctedNow,
		isMisplaced,
		matchCode,
		parseScanCode,
		progressPercent,
		stocktakesToForget,
		waitedTooLong,
		type StocktakeAction,
		type StocktakeMethod,
		type StocktakeStatus
	} from '#lib/stocktake.ts';
	import {
		deviceId,
		eventsFor,
		fetchJson,
		forgetStocktake,
		getMeta,
		keepStorage,
		keptStocktakes,
		loadSnapshot,
		newClientId,
		putEvent,
		putItems,
		saveSnapshot,
		saveSnapshotMeta,
		sendableBy,
		sendWaiting,
		setMeta,
		storageWorks,
		type QueuedEvent,
		type Reach
	} from '#lib/stocktake-offline.ts';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Camera from '@lucide/svelte/icons/camera';
	import CameraOff from '@lucide/svelte/icons/camera-off';
	import Check from '@lucide/svelte/icons/check';
	import CloudOff from '@lucide/svelte/icons/cloud-off';
	import ImageUp from '@lucide/svelte/icons/image-up';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { onMount } from 'svelte';

	interface Snapshot {
		stocktake: { id: number; number: string; name: string | null; status: StocktakeStatus; locationId: number; locationPath: string };
		locations: { id: number; path: string; code: string; parentId: number | null }[];
		parents: [number, number | null][];
		items: CompactItem[];
		conditions: { id: number; label: string }[];
		settings: { partsWithWhole: boolean; refreshSeconds: number; beep: boolean; vibrate: boolean; phoneKeepDays?: number; waitingWarnHours?: number; clockWarnMinutes?: number };
		me?: { id: string; name: string };
		cursor: number;
		fetchedAt: string;
		serverTime?: string;
	}
	type LastKind = 'found' | 'misplaced' | 'already' | 'unknown' | 'checking' | 'late' | 'undone' | 'notOnList';
	interface Last {
		kind: LastKind;
		clientId: string | null;
		objectId: number | null;
		number: string;
		title: string;
		message: string;
	}

	const id = Number(page.params.id);
	const appName = $derived(page.data.brand?.appName || 'Collection Mgr - Lite');

	let snap = $state<Snapshot | null>(null);
	let events = $state<QueuedEvent[]>([]);
	// Whether the server can be used: ok, offline (no connection), signin (signed out) or problem (the server refused).
	let reach = $state<Reach>({ kind: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'ok' });
	const online = $derived(reach.kind !== 'offline');
	const needSignIn = $derived(reach.kind === 'signin');
	let syncing = $state(false);
	let lastSyncAt = $state<Date | null>(null);
	let loadError = $state<string | null>(null);
	let storageOk = $state(true);
	let storageKept = $state(true);
	let device: string | null = null;
	let clockOffset = $state<number | null>(null);
	let locationId = $state<string>('');
	let last = $state<Last | null>(null);
	let conditionId = $state('');
	let note = $state('');
	let manual = $state('');
	let search = $state('');
	let tab = $state<'find' | 'recent'>('find');
	const secure = cameraAvailable();

	// Camera
	let video = $state<HTMLVideoElement | null>(null);
	let stream: MediaStream | null = null;
	let scanning = $state(false);
	let cameraError = $state<string | null>(null);
	let timer: ReturnType<typeof setInterval> | null = null;
	let recent = new Map<string, number>();
	let photoInput = $state<HTMLInputElement | null>(null);
	let manualInput = $state<HTMLInputElement | null>(null);

	const parents = $derived(new Map(snap?.parents ?? []));
	const byId = $derived(new Map((snap?.items ?? []).map((i) => [i.id, i])));
	const expected = $derived((snap?.items ?? []).filter((i) => i.e));
	const foundCount = $derived(expected.filter((i) => i.f).length);
	const toFind = $derived(
		expected
			.filter((i) => !i.f)
			.filter((i) => {
				const q = search.trim().toLowerCase();
				return !q || i.n.toLowerCase().includes(q) || (i.a ?? '').toLowerCase().includes(q) || i.t.toLowerCase().includes(q);
			})
	);
	const me = $derived(snap?.me ?? null);
	const mine = $derived(events.filter((e) => sendableBy(e, me?.id)));
	const waiting = $derived(mine.length);
	const oldestWaiting = $derived(mine.length ? mine.reduce((a, e) => (e.happenedAt < a ? e.happenedAt : a), mine[0].happenedAt) : null);
	// Scans another person made on this phone: they wait for that person to sign in here.
	const othersWaiting = $derived(events.filter((e) => !e.sent && !sendableBy(e, me?.id)));
	const othersNames = $derived([...new Set(othersWaiting.map((e) => e.userName || 'someone else'))].join(', '));
	const waitedLong = $derived(waitedTooLong(oldestWaiting, snap?.settings.waitingWarnHours ?? 24));
	const clockOff = $derived(clockIsOff(clockOffset, snap?.settings.clockWarnMinutes ?? 2));
	const status = $derived(snap?.stocktake.status ?? 'open');
	const closed = $derived(status !== 'open');
	const locId = $derived(Number(locationId) || snap?.stocktake.locationId || null);

	// ---------------------------------------------------------------------
	// Loading and syncing
	// ---------------------------------------------------------------------

	function noteClock(sentAt: number, receivedAt: number, serverTime: string | undefined) {
		if (!serverTime) return;
		const off = offsetFrom(sentAt, receivedAt, serverTime);
		if (off == null) return;
		clockOffset = off;
		if (storageOk) void setMeta('clockOffsetMs', off).catch(() => {});
	}

	async function fetchSnapshot() {
		const r = await fetchJson<Snapshot>(`/admin/stocktake/${id}/data`);
		if (r.reach.kind !== 'ok' || !r.data) {
			reach = r.reach;
			return false;
		}
		const fresh = r.data;
		noteClock(r.sentAt, r.receivedAt, fresh.serverTime);
		delete fresh.serverTime;
		snap = fresh;
		if (storageOk) {
			await saveSnapshot($state.snapshot(fresh)).catch(() => {});
			// The service worker sends waiting scans in the background as this person.
			if (fresh.me) await setMeta('currentUser', fresh.me).catch(() => {});
		}
		if (!locationId || !fresh.locations.some((l) => String(l.id) === locationId)) locationId = String(fresh.stocktake.locationId);
		reach = { kind: 'ok' };
		return true;
	}

	async function sync() {
		if (syncing || !snap) return;
		syncing = true;
		try {
			const out = await sendWaiting(id, mine, {
				device,
				save: async (ev) => {
					if (storageOk) await putEvent($state.snapshot(ev)).catch(() => {});
				}
			});
			if (out.clockOffsetMs != null) {
				clockOffset = out.clockOffsetMs;
				if (storageOk) void setMeta('clockOffsetMs', out.clockOffsetMs).catch(() => {});
			}
			for (const r of out.results) {
				if (last && last.clientId === r.clientId) {
					const ev = events.find((e) => e.clientId === r.clientId);
					const kind: LastKind =
						r.outcome === 'unknown'
							? 'unknown'
							: r.outcome === 'late'
								? 'late'
								: r.outcome === 'failed' || r.outcome === 'other_person'
									? last.kind
									: r.result === 'misplaced'
										? 'misplaced'
										: ev?.action === 'not_found'
											? 'undone'
											: last.kind === 'checking' || last.kind === 'notOnList'
												? 'found'
												: last.kind;
					last = { ...last, kind, objectId: r.objectId ?? last.objectId, number: r.objectNumber ?? last.number, title: r.title ?? last.title, message: r.message };
				}
			}
			events = [...events];
			if (out.reach.kind !== 'ok') {
				reach = out.reach;
				return;
			}
			// Everyone's progress since the last fetch.
			const r = await fetchJson<{ status: StocktakeStatus; items: CompactItem[]; cursor: number; serverTime?: string }>(`/admin/stocktake/${id}/data?since=${snap.cursor}`);
			if (r.reach.kind !== 'ok' || !r.data) {
				reach = r.reach;
				return;
			}
			const changes = r.data;
			if (snap) {
				const list = [...snap.items];
				const index = new Map(list.map((x, i) => [x.id, i]));
				for (const it of changes.items) {
					const at = index.get(it.id);
					if (at === undefined) list.push(it);
					else list[at] = it;
				}
				snap = { ...snap, items: list, cursor: changes.cursor, stocktake: { ...snap.stocktake, status: changes.status }, fetchedAt: new Date().toISOString() };
				if (storageOk) {
					// Only the objects that changed are written, so long lists stay quick.
					await putItems(id, $state.snapshot(changes.items)).catch(() => {});
					const { items: _items, ...meta } = $state.snapshot(snap);
					await saveSnapshotMeta(meta).catch(() => {});
				}
			}
			reach = { kind: 'ok' };
			lastSyncAt = new Date();
		} finally {
			syncing = false;
		}
	}

	/** Ask the service worker to send waiting scans when the connection returns, even if this page is closed (Chrome and Android). */
	function sendLater() {
		if (!storageOk || !('serviceWorker' in navigator)) return;
		void navigator.serviceWorker.ready
			.then((reg) => (reg as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } }).sync?.register('cml-stocktake-send'))
			.catch(() => {});
	}

	// ---------------------------------------------------------------------
	// Recording
	// ---------------------------------------------------------------------

	let audio: AudioContext | null = null;
	function feedback(good: boolean) {
		if (snap?.settings.vibrate && 'vibrate' in navigator) navigator.vibrate(good ? 60 : [80, 60, 80]);
		if (!snap?.settings.beep) return;
		try {
			audio ??= new AudioContext();
			const osc = audio.createOscillator();
			const gain = audio.createGain();
			osc.frequency.value = good ? 1046 : 330;
			gain.gain.value = 0.08;
			osc.connect(gain).connect(audio.destination);
			osc.start();
			osc.stop(audio.currentTime + (good ? 0.09 : 0.25));
		} catch {
			// no sound on this device
		}
	}

	async function record(action: StocktakeAction, opts: { objectId?: number | null; code?: string | null; method: StocktakeMethod; conditionId?: number | null; note?: string | null }) {
		if (!snap || closed) return;
		const item = opts.objectId ? byId.get(opts.objectId) : opts.code ? matchCode(opts.code, snap.items.map((i) => ({ ...i, objectNumber: i.n, accessionNumber: i.a }))) : null;
		const ev: QueuedEvent = {
			clientId: newClientId(),
			stocktakeId: id,
			action,
			objectId: item?.id ?? null,
			code: item ? item.n : (opts.code ?? null),
			method: opts.method,
			locationId: locId,
			conditionId: opts.conditionId ?? null,
			note: opts.note ?? null,
			// Corrected by how far this phone's clock is out, so the latest action really wins.
			happenedAt: correctedNow(clockOffset),
			userId: me?.id ?? null,
			userName: me?.name ?? null,
			sent: false,
			label: item ? `${item.a ?? item.n} ${item.t}` : (parseScanCode(opts.code ?? '') || '?')
		};
		events = [ev, ...events];
		// Kept on the phone first of all, while the list below updates straight away.
		const kept = storageOk ? putEvent($state.snapshot(ev)).catch(() => (storageOk = false)) : null;

		if (item) {
			const wasFound = item.f;
			const found = action === 'found';
			// Apply on the phone straight away, so the list is right even offline.
			const list = snap.items.map((i) => {
				if (i.id === item.id) return { ...i, f: found, fl: found ? locId : null, c: opts.conditionId ?? (found ? i.c : null), note: opts.note ?? i.note, m: found ? (i.f ? i.m : opts.method) : null };
				if (snap!.settings.partsWithWhole && isPartOf(i, item.id)) {
					if (found && !i.f) return { ...i, f: true, fl: locId, m: 'whole' as const };
					if (!found && i.m === 'whole') return { ...i, f: false, fl: null, m: null };
				}
				return i;
			});
			const changed = list.filter((x, n) => x !== snap!.items[n]);
			snap = { ...snap, items: list };
			// Kept on the phone too, so the list is still right if the page is reopened offline.
			if (storageOk) void putItems(id, $state.snapshot(changed)).catch(() => {});
			const misplaced = found && isMisplaced(item.l, locId, parents);
			const kind: LastKind = !found ? 'undone' : opts.conditionId || opts.note ? (misplaced ? 'misplaced' : 'found') : wasFound ? 'already' : misplaced ? 'misplaced' : item.e ? 'found' : 'notOnList';
			const where = snap.locations.find((l) => l.id === item.l)?.path;
			last = {
				kind,
				clientId: ev.clientId,
				objectId: item.id,
				number: item.a ?? item.n,
				title: item.t,
				message: !found
					? 'No longer marked as found.'
					: misplaced
						? `Recorded ${where ? `at ${where}` : 'somewhere else'}. Flagged as misplaced for review.`
						: wasFound && !opts.conditionId && !opts.note
							? 'Already found.'
							: kind === 'notOnList'
								? 'Not on the list when the stocktake started, but recorded inside this location.'
								: 'Found.'
			};
			if (found && !wasFound) {
				conditionId = '';
				note = '';
			}
			feedback(found && !misplaced);
		} else {
			last = { kind: 'checking', clientId: ev.clientId, objectId: null, number: ev.label, title: '', message: online ? 'Not on this list. Checking with the server.' : 'Not on this list. It will be checked when the phone is back online.' };
			feedback(false);
		}
		await kept;
		await sync();
		if (reach.kind === 'offline') sendLater();
	}

	function isPartOf(i: CompactItem, wholeId: number): boolean {
		let p = i.p;
		const seen = new Set<number>();
		while (p != null && !seen.has(p)) {
			if (p === wholeId) return true;
			seen.add(p);
			p = byId.get(p)?.p ?? null;
		}
		return false;
	}

	function handleCode(raw: string, method: StocktakeMethod) {
		const code = raw.trim();
		if (!code) return;
		const key = parseScanCode(code).toUpperCase();
		const now = Date.now();
		// The camera sees the same label many times a second: count it once every few seconds.
		if (method === 'scan' && (recent.get(key) ?? 0) > now - 3000) return;
		recent.set(key, now);
		void record('found', { code, method });
	}

	function submitManual(e: SubmitEvent) {
		e.preventDefault();
		handleCode(manual, 'typed');
		manual = '';
		manualInput?.focus();
	}

	function saveDetails() {
		if (!last?.objectId) return;
		void record('found', { objectId: last.objectId, method: 'typed', conditionId: Number(conditionId) || null, note: note.trim() || null });
	}

	function undo() {
		if (!last?.objectId) return;
		void record('not_found', { objectId: last.objectId, method: 'typed' });
	}

	// ---------------------------------------------------------------------
	// Camera and photo
	// ---------------------------------------------------------------------

	async function startCamera() {
		cameraError = null;
		try {
			const reader = await getReader();
			stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
			if (!video) return;
			video.srcObject = stream;
			await video.play();
			scanning = true;
			let busy = false;
			timer = setInterval(async () => {
				if (busy || !video || video.readyState < 2) return;
				busy = true;
				try {
					for (const code of await reader.detect(video)) handleCode(code, 'scan');
				} catch {
					// a frame that could not be read
				} finally {
					busy = false;
				}
			}, 250);
		} catch (e) {
			const name = (e as Error).name;
			cameraError =
				name === 'NotAllowedError'
					? 'The camera was not allowed. Allow camera access for this site in the browser settings, then try again.'
					: name === 'NotFoundError'
						? 'No camera was found on this device.'
						: 'The camera could not start. Use Take photo or type the number instead.';
			stopCamera();
		}
	}

	function stopCamera() {
		if (timer) clearInterval(timer);
		timer = null;
		stream?.getTracks().forEach((t) => t.stop());
		stream = null;
		if (video) video.srcObject = null;
		scanning = false;
	}

	async function readPhoto(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		try {
			const reader = await getReader();
			const bitmap = await createImageBitmap(file);
			const codes = await reader.detect(bitmap);
			if (!codes.length) {
				last = { kind: 'unknown', clientId: null, objectId: null, number: '', title: '', message: 'No barcode or QR code found in the photo. Try again closer, with the label flat and well lit.' };
				feedback(false);
				return;
			}
			for (const code of codes) handleCode(code, 'photo');
		} catch {
			last = { kind: 'unknown', clientId: null, objectId: null, number: '', title: '', message: 'The photo could not be read. Type the number instead.' };
		}
	}

	// ---------------------------------------------------------------------

	/** Ask the service worker to keep this page and its start up data for offline use (also when opened from a link inside the app). */
	function keepPageOffline() {
		if (!('serviceWorker' in navigator)) return;
		void navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: 'keep-scan-page', path: location.pathname })).catch(() => {});
	}

	/** Forget stocktakes that closed long ago and have nothing waiting, so the phone does not fill up. */
	async function tidyPhone(keepDays: number) {
		const kept = await keptStocktakes().catch(() => []);
		for (const old of stocktakesToForget(kept, keepDays)) if (old !== id) await forgetStocktake(old).catch(() => {});
	}

	onMount(() => {
		const saved = localStorage.getItem(`cml-stocktake-location-${id}`);
		if (saved) locationId = saved;
		let interval: ReturnType<typeof setInterval> | null = null;
		(async () => {
			storageOk = await storageWorks();
			if (storageOk) {
				storageKept = await keepStorage();
				device = await deviceId().catch(() => null);
				clockOffset = await getMeta<number>('clockOffsetMs').catch(() => null);
				const kept = await loadSnapshot<Snapshot>(id).catch(() => null);
				if (kept) {
					snap = kept;
					if (!locationId) locationId = String(kept.stocktake.locationId);
				}
				events = await eventsFor(id).catch(() => []);
			}
			const ok = await fetchSnapshot();
			if (!ok && !snap && reach.kind !== 'signin') {
				loadError =
					reach.kind === 'problem'
						? reach.message
						: 'This stocktake has not been opened on this phone before, and the server cannot be reached. Open it once while online.';
			}
			if (ok) {
				keepPageOffline();
				if (storageOk) void tidyPhone(snap?.settings.phoneKeepDays ?? 30);
			}
			void sync();
			interval = setInterval(() => {
				if (document.visibilityState === 'visible') void sync();
			}, Math.max(5, snap?.settings.refreshSeconds ?? 15) * 1000);
		})();
		const goOnline = () => {
			if (reach.kind === 'offline') reach = { kind: 'ok' };
			void sync();
		};
		const goOffline = () => (reach = { kind: 'offline' });
		// Warn before leaving while scans are still only on this phone.
		const beforeUnload = (e: BeforeUnloadEvent) => {
			if (!waiting) return;
			sendLater();
			e.preventDefault();
			e.returnValue = '';
		};
		// The service worker may send scans in the background: show what it sent.
		const fromWorker = (e: MessageEvent) => {
			if (e.data?.type === 'stocktake-sent' && e.data.stocktakeId === id && storageOk) void eventsFor(id).then((list) => (events = list)).catch(() => {});
		};
		window.addEventListener('online', goOnline);
		window.addEventListener('offline', goOffline);
		window.addEventListener('beforeunload', beforeUnload);
		navigator.serviceWorker?.addEventListener('message', fromWorker);
		return () => {
			if (interval) clearInterval(interval);
			stopCamera();
			window.removeEventListener('online', goOnline);
			window.removeEventListener('offline', goOffline);
			window.removeEventListener('beforeunload', beforeUnload);
			navigator.serviceWorker?.removeEventListener('message', fromWorker);
		};
	});

	$effect(() => {
		if (locationId) localStorage.setItem(`cml-stocktake-location-${id}`, locationId);
	});

	const lastStyle: Record<LastKind, string> = {
		found: 'border-success/40 bg-success/10',
		already: 'border-border bg-muted/50',
		notOnList: 'border-success/40 bg-success/10',
		misplaced: 'border-warning/50 bg-warning/10',
		unknown: 'border-destructive/40 bg-destructive/10',
		late: 'border-destructive/40 bg-destructive/10',
		checking: 'border-border bg-muted/50',
		undone: 'border-border bg-muted/50'
	};
	const lastTitle: Record<LastKind, string> = {
		found: 'Found',
		already: 'Already found',
		notOnList: 'Found',
		misplaced: 'Misplaced',
		unknown: 'Unknown code',
		late: 'Not saved',
		checking: 'Checking',
		undone: 'Tick taken off'
	};
	const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
</script>

<svelte:head>
	<title>Scan {snap?.stocktake.number ?? 'stocktake'} · {appName}</title>
	<meta name="theme-color" content="#1E4D5C" />
</svelte:head>

<div class="min-h-screen overflow-x-hidden bg-background">
	<header class="sticky top-0 z-10 border-b bg-card">
		<div class="mx-auto flex max-w-xl items-center gap-2 px-3 py-2">
			<Button variant="ghost" size="icon" href="/admin/stocktake/{id}" aria-label="Back to the stocktake"><ArrowLeft /></Button>
			<div class="min-w-0 flex-1">
				<h1 class="truncate text-base leading-tight font-semibold">Scan {snap?.stocktake.number ?? ''}</h1>
				<p class="truncate text-xs text-muted-foreground">{snap?.stocktake.locationPath ?? 'Loading'}</p>
			</div>
			{#if reach.kind === 'problem'}
				<Badge variant="destructive" class="gap-1"><TriangleAlert class="size-3" /> Not saving{waiting ? ` · ${waiting} waiting` : ''}</Badge>
			{:else if reach.kind === 'signin'}
				<Badge variant="destructive">Signed out{waiting ? ` · ${waiting} waiting` : ''}</Badge>
			{:else if !online}
				<Badge variant="warning" class="gap-1"><CloudOff class="size-3" /> Offline{waiting ? ` · ${waiting} waiting` : ''}</Badge>
			{:else if syncing}
				<Badge variant="secondary" class="gap-1"><RefreshCw class="size-3 animate-spin" /> Saving</Badge>
			{:else if waiting}
				<Badge variant="warning">{waiting} waiting</Badge>
			{:else}
				<Badge variant="success" class="gap-1"><Check class="size-3" /> All saved</Badge>
			{/if}
			<HelpButton helpTopic="stocktake-scan" />
		</div>
	</header>

	<main class="mx-auto grid max-w-xl grid-cols-[minmax(0,1fr)] gap-4 px-3 py-4">
		{#if needSignIn}
			<Alert variant="destructive"><TriangleAlert /><p>You are signed out. Your scans are kept on this phone. <a href="/admin/signin?next=/admin/stocktake/{id}/scan" class="font-medium underline">Sign in again</a> to send them.</p></Alert>
		{/if}
		{#if reach.kind === 'problem'}
			<Alert variant="destructive"><TriangleAlert /><p>{reach.message} Your scans are kept on this phone and will be tried again. <button class="font-medium underline" onclick={() => sync()}>Try now</button></p></Alert>
		{/if}
		{#if waitedLong}
			<Alert variant="warning"
				><TriangleAlert /><p>
					{waiting} scan{waiting === 1 ? ' has' : 's have'} waited on this phone since {new Date(oldestWaiting!).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. Connect to Wi-Fi or mobile data and keep this page open to send {waiting === 1 ? 'it' : 'them'}.
				</p></Alert
			>
		{/if}
		{#if othersWaiting.length}
			<Alert
				><TriangleAlert /><p>
					{othersWaiting.length} scan{othersWaiting.length === 1 ? '' : 's'} made on this phone by {othersNames} {othersWaiting.length === 1 ? 'is' : 'are'} waiting for them to sign in here, so {othersWaiting.length === 1 ? 'it is' : 'they are'} recorded under their name.
				</p></Alert
			>
		{/if}
		{#if clockOff && clockOffset != null}
			<Alert variant="warning"
				><TriangleAlert /><p>
					This phone's clock is {Math.round(Math.abs(clockOffset) / 60000)} minute{Math.round(Math.abs(clockOffset) / 60000) === 1 ? '' : 's'}
					{clockOffset > 0 ? 'fast' : 'slow'}. Scans are corrected for it, but turn on automatic date and time in the phone's settings.
				</p></Alert
			>
		{/if}
		{#if !storageOk}
			<Alert variant="warning"><TriangleAlert /><p>This browser will not let the page keep scans on the phone (private browsing can do this), so stay online while scanning.</p></Alert>
		{/if}
		{#if loadError}
			<Alert variant="destructive"><TriangleAlert /><p>{loadError}</p></Alert>
		{/if}
		{#if closed}
			<Alert variant="destructive"><TriangleAlert /><p>This stocktake is {status === 'finished' ? 'finished' : 'cancelled'}, so new scans are not saved. <a href="/admin/stocktake/{id}" class="underline">See the report</a>.</p></Alert>
		{/if}

		{#if snap}
			<section class="rounded-xl border bg-card p-3 shadow-xs">
				<div class="flex items-baseline justify-between gap-2">
					<p class="text-sm text-muted-foreground">Found</p>
					<p class="text-lg font-semibold tabular-nums">{foundCount} <span class="text-sm font-normal text-muted-foreground">of {expected.length}</span></p>
				</div>
				<div class="mt-1 h-2 overflow-hidden rounded-full bg-muted"><div class="h-full bg-primary transition-all" style="width: {progressPercent(foundCount, expected.length)}%"></div></div>
				<div class="mt-3 grid gap-1.5">
					<Label for="scanLocation" class="text-xs text-muted-foreground">Checking in</Label>
					<NativeSelect id="scanLocation" bind:value={locationId} class="w-full">
						{#each snap.locations as l (l.id)}<option value={String(l.id)}>{l.path} ({l.code})</option>{/each}
					</NativeSelect>
				</div>
			</section>

			<section class="overflow-hidden rounded-xl border bg-card shadow-xs">
				<div class="relative aspect-[4/3] overflow-hidden bg-black {scanning ? '' : 'hidden'}">
					<!-- svelte-ignore a11y_media_has_caption -->
					<video bind:this={video} playsinline muted class="size-full object-cover"></video>
					<div class="pointer-events-none absolute inset-x-8 top-1/2 h-1/3 -translate-y-1/2 rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.25)]"></div>
				</div>
				<div class="grid gap-2 p-3">
					{#if secure}
						{#if scanning}
							<Button variant="outline" onclick={stopCamera}><CameraOff /> Stop camera</Button>
						{:else}
							<Button size="lg" onclick={startCamera} disabled={closed}><Camera /> Start camera</Button>
						{/if}
					{:else}
						<p class="text-sm text-muted-foreground">The live camera needs a secure (https) address. Take a photo of the label instead, or type the number.</p>
					{/if}
					<Button variant={secure ? 'outline' : 'default'} size={secure ? 'default' : 'lg'} onclick={() => photoInput?.click()} disabled={closed}><ImageUp /> Take photo of label</Button>
					<input bind:this={photoInput} type="file" accept="image/*" capture="environment" class="hidden" onchange={readPhoto} />
					{#if cameraError}<p class="text-sm text-destructive">{cameraError}</p>{/if}
					<form onsubmit={submitManual} class="flex gap-2">
						<Input bind:ref={manualInput} bind:value={manual} placeholder="Type or scan a number" aria-label="Object number or accession number" autocapitalize="characters" autocomplete="off" enterkeyhint="go" disabled={closed} />
						<Button type="submit" variant="outline" disabled={closed || !manual.trim()}>Record</Button>
					</form>
				</div>
			</section>

			{#if last}
				<section class="rounded-xl border-2 p-3 {lastStyle[last.kind]}" aria-live="polite">
					<p class="text-xs font-semibold tracking-wide uppercase">{lastTitle[last.kind]}</p>
					{#if last.title}<p class="text-lg leading-snug font-semibold">{last.title}</p>{/if}
					{#if last.number}<p class="font-mono text-sm">{last.number}</p>{/if}
					<p class="mt-1 text-sm">{last.message}</p>
					{#if last.objectId && last.kind !== 'undone' && last.kind !== 'late' && !closed}
						<div class="mt-3 grid gap-2 border-t pt-3">
							<div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-2">
								<NativeSelect bind:value={conditionId} aria-label="Condition" class="w-full">
									<option value="">Condition</option>
									{#each snap.conditions as c (c.id)}<option value={String(c.id)}>{c.label}</option>{/each}
								</NativeSelect>
								<Input bind:value={note} placeholder="Note (optional)" aria-label="Note" maxlength={1000} />
							</div>
							<div class="flex justify-between gap-2">
								<Button variant="ghost" size="sm" onclick={undo}>Undo</Button>
								<Button variant="outline" size="sm" onclick={saveDetails} disabled={!conditionId && !note.trim()}>Save condition and note</Button>
							</div>
						</div>
					{/if}
				</section>
			{/if}

			<section class="rounded-xl border bg-card shadow-xs">
				<div class="border-b px-3 pt-2">
					<Tabs.Root value={tab} onValueChange={(v) => (tab = v as 'find' | 'recent')}>
						<Tabs.List variant="line">
							<Tabs.Trigger value="find">To find ({expected.length - foundCount})</Tabs.Trigger>
							<Tabs.Trigger value="recent">My scans ({events.length})</Tabs.Trigger>
						</Tabs.List>
					</Tabs.Root>
				</div>
				{#if tab === 'find'}
					<div class="p-3"><Input bind:value={search} placeholder="Search the list" aria-label="Search the list" /></div>
					<ul class="max-h-[28rem] divide-y overflow-y-auto">
						{#each toFind.slice(0, 300) as i (i.id)}
							<li class="flex items-center gap-3 px-3 py-2.5">
								<div class="min-w-0 flex-1">
									<p class="truncate font-medium">{i.t}</p>
									<p class="truncate text-xs text-muted-foreground">{i.a ?? i.n} · {snap.locations.find((l) => l.id === i.l)?.path ?? ''}</p>
								</div>
								<Button variant="outline" size="sm" onclick={() => record('found', { objectId: i.id, method: 'tick' })} disabled={closed} aria-label="Mark {i.n} as found"><Check /> Found</Button>
							</li>
						{:else}
							<li class="px-3 py-6 text-center text-sm text-muted-foreground">{search ? 'Nothing on the list matches.' : 'Everything on the list has been found.'}</li>
						{/each}
						{#if toFind.length > 300}<li class="px-3 py-2 text-center text-xs text-muted-foreground">Showing 300 of {toFind.length}. Search to find others.</li>{/if}
					</ul>
				{:else}
					<ul class="max-h-[28rem] divide-y overflow-y-auto">
						{#each events.slice(0, 200) as e (e.clientId)}
							<li class="flex items-start gap-3 px-3 py-2.5 text-sm">
								<span class="w-12 shrink-0 text-xs text-muted-foreground tabular-nums">{time(e.happenedAt)}</span>
								<div class="min-w-0 flex-1">
									<p class="truncate">{e.action === 'not_found' ? 'Untick: ' : ''}{e.label}</p>
									{#if e.message}<p class="text-xs text-muted-foreground">{e.message}</p>{/if}
								</div>
								{#if !e.sent && e.outcome === 'other_person'}<Badge variant="secondary">Waiting for {e.userName ?? 'them'}</Badge>
								{:else if !e.sent && e.outcome === 'failed'}<Badge variant="destructive">Retrying</Badge>
								{:else if !e.sent}<Badge variant="warning">Waiting</Badge>
								{:else if e.outcome === 'applied'}<Badge variant="success">Saved</Badge>
								{:else if e.outcome === 'unknown'}<Badge variant="destructive">Unknown</Badge>
								{:else if e.outcome === 'late'}<Badge variant="destructive">Arrived late</Badge>
								{:else}<Badge variant="secondary">Saved</Badge>{/if}
							</li>
						{:else}
							<li class="px-3 py-6 text-center text-sm text-muted-foreground">Scans you make on this phone appear here, with whether each has been sent.</li>
						{/each}
					</ul>
				{/if}
			</section>

			<p class="pb-6 text-center text-xs text-muted-foreground">
				List from {time(snap.fetchedAt)}{#if lastSyncAt}, last saved {lastSyncAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{/if}.
				{#if waiting}{waiting} scan{waiting === 1 ? '' : 's'} kept on this phone until {reach.kind === 'ok' ? 'sent' : reach.kind === 'signin' ? 'you sign in again' : 'the connection is back'}.{/if}
				{#if !storageKept}This browser may clear kept scans if the phone runs short of space or this page is not opened for 7 days; adding the app to the Home Screen helps.{/if}
				<button class="underline" onclick={() => sync()}>Send now</button>
			</p>
		{:else if !loadError}
			<p class="py-10 text-center text-muted-foreground">Loading the stocktake</p>
		{/if}
	</main>
</div>
