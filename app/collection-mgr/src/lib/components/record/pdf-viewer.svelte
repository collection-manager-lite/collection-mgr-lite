<script lang="ts">
	/**
	 * Built in PDF viewer (pdf.js), so documents open the same way on desktop,
	 * tablet and phone. Pages are drawn as they scroll into view.
	 */
	import { onDestroy } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import Download from '@lucide/svelte/icons/download';
	import ZoomIn from '@lucide/svelte/icons/zoom-in';
	import ZoomOut from '@lucide/svelte/icons/zoom-out';
	import type { PDFDocumentProxy } from 'pdfjs-dist';

	let { open = $bindable(false), url, title, downloadUrl }: { open?: boolean; url: string; title: string; downloadUrl: string } = $props();

	let doc = $state<PDFDocumentProxy | null>(null);
	let pages = $state(0);
	let zoom = $state(1);
	let failed = $state<string | null>(null);
	let container = $state<HTMLDivElement | null>(null);
	let observer: IntersectionObserver | null = null;
	const drawn = new Map<number, number>();

	async function load(src: string) {
		failed = null;
		doc = null;
		pages = 0;
		drawn.clear();
		try {
			const pdfjs = await import('pdfjs-dist');
			if (!pdfjs.GlobalWorkerOptions.workerSrc) {
				pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
			}
			const d = await pdfjs.getDocument({ url: src, withCredentials: true }).promise;
			doc = d;
			pages = d.numPages;
		} catch (err) {
			failed = (err as Error).message || 'The document could not be opened.';
		}
	}

	async function draw(canvas: HTMLCanvasElement, n: number) {
		if (!doc || !container) return;
		if (drawn.get(n) === zoom) return;
		drawn.set(n, zoom);
		const page = await doc.getPage(n);
		const fit = (container.clientWidth - 32) / page.getViewport({ scale: 1 }).width;
		const viewport = page.getViewport({ scale: Math.max(0.2, fit * zoom) });
		const ratio = window.devicePixelRatio || 1;
		canvas.width = Math.floor(viewport.width * ratio);
		canvas.height = Math.floor(viewport.height * ratio);
		canvas.style.width = `${Math.floor(viewport.width)}px`;
		canvas.style.height = `${Math.floor(viewport.height)}px`;
		await page.render({ canvas, viewport, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined }).promise;
	}

	function pageCanvas(canvas: HTMLCanvasElement, n: number) {
		canvas.dataset.page = String(n);
		observer ??= new IntersectionObserver(
			(entries) => {
				for (const e of entries) if (e.isIntersecting) void draw(e.target as HTMLCanvasElement, Number((e.target as HTMLElement).dataset.page));
			},
			{ root: container, rootMargin: '600px 0px' }
		);
		observer.observe(canvas);
		return { destroy: () => observer?.unobserve(canvas) };
	}

	function setZoom(z: number) {
		zoom = Math.min(3, Math.max(0.5, Math.round(z * 4) / 4));
		drawn.clear();
		container?.querySelectorAll('canvas').forEach((c) => {
			const r = c.getBoundingClientRect();
			const box = container!.getBoundingClientRect();
			if (r.bottom > box.top - 600 && r.top < box.bottom + 600) void draw(c, Number(c.dataset.page));
		});
	}

	$effect(() => {
		if (open && url) void load(url);
		if (!open) {
			observer?.disconnect();
			observer = null;
			void doc?.loadingTask.destroy();
			doc = null;
		}
	});
	onDestroy(() => {
		observer?.disconnect();
		void doc?.loadingTask.destroy();
	});
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="flex h-[92dvh] max-w-[min(64rem,calc(100%-1rem))] flex-col gap-0 p-0 sm:max-w-[min(64rem,calc(100%-2rem))]">
		<div class="flex flex-wrap items-center gap-2 border-b px-4 py-2 pr-12">
			<Dialog.Title class="min-w-0 flex-1 truncate text-base font-semibold">{title}</Dialog.Title>
			{#if pages}<span class="text-sm text-muted-foreground">{pages} page{pages === 1 ? '' : 's'}</span>{/if}
			<Button variant="ghost" size="icon" aria-label="Zoom out" onclick={() => setZoom(zoom - 0.25)} disabled={zoom <= 0.5}><ZoomOut /></Button>
			<span class="w-12 text-center text-sm tabular-nums">{Math.round(zoom * 100)}%</span>
			<Button variant="ghost" size="icon" aria-label="Zoom in" onclick={() => setZoom(zoom + 0.25)} disabled={zoom >= 3}><ZoomIn /></Button>
			<Button variant="outline" size="sm" href={downloadUrl}><Download /> Download</Button>
		</div>
		<div bind:this={container} class="flex-1 overflow-auto bg-muted p-4">
			{#if failed}
				<p class="mx-auto max-w-md rounded-lg bg-card p-4 text-sm">This PDF could not be shown here ({failed}). Use Download to open it on your device.</p>
			{:else if !doc}
				<p class="text-center text-sm text-muted-foreground">Opening...</p>
			{:else}
				<div class="flex flex-col items-center gap-4">
					{#each Array.from({ length: pages }, (_, i) => i + 1) as n (n)}
						<canvas use:pageCanvas={n} class="max-w-none bg-white shadow" style="width: 100%; aspect-ratio: 1 / 1.414" aria-label="Page {n}"></canvas>
					{/each}
				</div>
			{/if}
		</div>
	</Dialog.Content>
</Dialog.Root>
