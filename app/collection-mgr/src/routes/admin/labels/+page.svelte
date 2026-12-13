<script lang="ts">
	import { page as appPage } from '$app/state';
	import { HelpButton } from '#lib/components/help/index.ts';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { code128Bars, code128Svg, canEncode } from '#lib/barcode.ts';
	import { PAGE_SIZES, perSheet, placeLabels } from '#lib/labels.ts';
	import { objectWebUrl, qrSvg } from '#lib/qr.ts';
	import { HAZARD_ICON_RATIO, hazardIconSvg } from '#lib/hazard-icon.ts';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Printer from '@lucide/svelte/icons/printer';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { untrack } from 'svelte';

	let { data } = $props();

	/** Widest a single bar module gets, so barcodes on wide labels stay a sensible length. */
	const MAX_MODULE_MM = 0.5;
	/** Below this, many scanners struggle (about 7.5 thousandths of an inch). */
	const MIN_MODULE_MM = 0.19;

	// Starting choices come from Settings, Labels; changes here are for this print only.
	const start = untrack(() => ({
		sheetId: data.sheets.some((s) => s.id === data.settings.defaultSheet) ? data.settings.defaultSheet : data.sheets[0].id,
		showTitle: data.settings.showTitle,
		showAccession: data.settings.showAccessionNumber,
		showQr: data.settings.showQrCode,
		// Older saved settings have no hazard switch; the icon is on unless an Admin turned it off.
		showHazard: data.settings.showHazardIcon !== false
	}));
	let sheetId = $state(start.sheetId);
	let skip = $state(0);
	let copies = $state(1);
	let showTitle = $state(start.showTitle);
	let showAccession = $state(start.showAccession);
	let showQr = $state(start.showQr);
	let showHazard = $state(start.showHazard);
	const hazardCount = $derived(data.objects.filter((o) => o.hazardous).length);
	/** QR codes need a little height to scan with a phone. */
	const MIN_QR_LABEL_MM = 18;

	const sheet = $derived(data.sheets.find((s) => s.id === sheetId) ?? data.sheets[0]);
	const page = $derived(PAGE_SIZES[sheet.page]);
	const n = $derived(perSheet(sheet));
	const safeSkip = $derived(Math.min(Math.max(0, Math.floor(Number(skip) || 0)), n - 1));
	const safeCopies = $derived(Math.min(Math.max(1, Math.floor(Number(copies) || 1)), 50));

	const items = $derived(data.objects.flatMap((o) => Array.from({ length: safeCopies }, () => o)));
	const places = $derived(placeLabels(sheet, items.length, safeSkip));
	const sheetCount = $derived(places.length ? places[places.length - 1].sheet + 1 : 0);
	const sheets = $derived(Array.from({ length: sheetCount }, (_, i) => i));

	// Sizes inside a label, in mm.
	const pad = $derived(sheet.height < 15 ? 0.8 : sheet.height < 25 ? 1.2 : 2);
	const qrFits = $derived(sheet.height >= MIN_QR_LABEL_MM);
	const qrOn = $derived(showQr && qrFits);
	const qrSide = $derived(qrOn ? Math.min(sheet.height - pad * 2, (sheet.width - pad * 2) * 0.38) : 0);
	const qrGap = $derived(qrOn ? pad : 0);
	const innerW = $derived(sheet.width - pad * 2 - qrSide - qrGap);
	// Hazard sign on the far left of hazardous objects' labels: as tall as fits, but never more
	// than about an eighth of the label's width or 12 mm wide, so the barcode keeps room to scan
	// even with a QR code beside it (a 63.5 mm wide L7160 label gets an 8 mm sign).
	const hazardOn = $derived(showHazard && hazardCount > 0);
	const hazardW = $derived(hazardOn ? Math.min((sheet.height - pad * 2) * 0.75 * HAZARD_ICON_RATIO, sheet.width * 0.13, 12) : 0);
	const hazardGap = $derived(hazardOn ? pad : 0);
	/**
	 * QR code side on one label. On a hazardous label the QR code gives up the sign's room (down to
	 * 60% of its size), so the barcode stays as wide as on the other labels and still scans.
	 */
	const qrFor = (hazardous: boolean) => (hazardous && hazardOn && qrOn ? Math.max(qrSide - hazardW - hazardGap, qrSide * 0.6) : qrSide);
	/** Room left for the barcode on one label. */
	const textW = (hazardous: boolean) => (hazardous && hazardOn ? innerW + qrSide - qrFor(true) - hazardW - hazardGap : innerW);
	const hazardSvg = hazardIconSvg('Hazardous object');
	const font = $derived(Math.min(3.6, Math.max(1.7, sheet.height * 0.075)));
	const titleLines = $derived(sheet.height < 25 ? 1 : 2);

	const svgCache = new Map<string, { svg: string; modules: number }>();
	function barcode(text: string) {
		let hit = svgCache.get(text);
		if (!hit) {
			hit = canEncode(text) ? { svg: code128Svg(text), modules: code128Bars(text).modules } : { svg: '', modules: 0 };
			svgCache.set(text, hit);
		}
		return hit;
	}
	const qrCache = new Map<string, string>();
	function qr(objectNumber: string) {
		const url = objectWebUrl(data.web.base, objectNumber);
		let hit = qrCache.get(url);
		if (hit === undefined) {
			hit = qrSvg(url);
			qrCache.set(url, hit);
		}
		return hit;
	}
	const widest = $derived(Math.max(0, ...data.objects.map((o) => barcode(o.objectNumber).modules)));
	const tooDense = $derived(widest > 0 && textW(hazardCount > 0) / widest < MIN_MODULE_MM);
	const barWidth = (modules: number, hazardous: boolean) => Math.min(textW(hazardous), modules * MAX_MODULE_MM);

	async function print() {
		// Note the print in the change log, then open the browser's print dialog.
		try {
			const body = new FormData();
			body.set('count', String(items.length));
			body.set('sheet', sheet.codes);
			await fetch('?/printed', { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
		} catch {
			// Printing still works if the note could not be saved.
		}
		window.print();
	}
</script>

<svelte:head>
	<title>Print labels · {appPage.data.brand?.appName || 'Collection Mgr - Lite'}</title>
	{@html `<style>@page{size:${sheet.page === 'Letter' ? 'letter' : 'A4'};margin:0}</style>`}
</svelte:head>

<div class="min-h-screen bg-muted/40 print:min-h-0 print:bg-white">
	<header class="sticky top-0 z-10 border-b bg-card print:hidden">
		<div class="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-8">
			<Button variant="ghost" size="sm" href={data.back}><ArrowLeft /> Back</Button>
			<div class="min-w-0 flex-1">
				<h1 class="text-xl font-semibold tracking-tight">Print labels</h1>
				<p class="text-sm text-muted-foreground">
					{data.objects.length} object{data.objects.length === 1 ? '' : 's'}, {items.length} label{items.length === 1 ? '' : 's'} on {sheetCount} sheet{sheetCount === 1 ? '' : 's'}
				</p>
			</div>
			<HelpButton helpTopic="object-labels" />
			<Button onclick={print} disabled={items.length === 0}><Printer /> Print</Button>
		</div>
		<div class="mx-auto grid max-w-6xl gap-3 px-4 pb-4 sm:grid-cols-2 sm:px-8 lg:grid-cols-[2fr_1fr_1fr_auto]">
			<div class="grid gap-1.5">
				<Label for="sheet">Label sheet</Label>
				<NativeSelect id="sheet" class="w-full" bind:value={sheetId}>
					{#each data.sheets as s (s.id)}<option value={s.id}>{s.codes}: {s.name}</option>{/each}
				</NativeSelect>
			</div>
			<div class="grid gap-1.5">
				<Label for="skip">Skip used labels</Label>
				<Input id="skip" type="number" min={0} max={n - 1} bind:value={skip} />
			</div>
			<div class="grid gap-1.5">
				<Label for="copies">Copies of each</Label>
				<Input id="copies" type="number" min={1} max={50} bind:value={copies} />
			</div>
			<div class="flex flex-wrap items-end gap-4 pb-1.5 text-sm">
				<label class="flex items-center gap-2"><Switch bind:checked={showTitle} /> Title</label>
				<label class="flex items-center gap-2"><Switch bind:checked={showAccession} /> Accession number</label>
				<label class="flex items-center gap-2"><Switch bind:checked={showQr} /> QR code</label>
				{#if hazardCount}<label class="flex items-center gap-2"><Switch bind:checked={showHazard} /> Hazard icon</label>{/if}
			</div>
		</div>
	</header>

	<main class="mx-auto max-w-6xl px-4 py-6 sm:px-8 print:m-0 print:max-w-none print:p-0">
		<div class="print:hidden">
			{#if data.truncated}
				<Alert variant="warning" class="mb-4"><TriangleAlert /><p>Only the first {data.maxLabels} objects are shown. Narrow the filters on the Objects page to print the rest.</p></Alert>
			{/if}
			{#if tooDense}
				<Alert variant="warning" class="mb-4">
					<TriangleAlert />
					<p>These labels are narrow for the barcode, so some scanners may struggle. Try a wider label, or test one sheet first.</p>
				</Alert>
			{/if}
			{#if hazardCount && !showHazard}
				<Alert variant="warning" class="mb-4">
					<TriangleAlert />
					<p>
						{hazardCount} of these objects {hazardCount === 1 ? 'is' : 'are'} hazardous, but the hazard icon is turned off, so {hazardCount === 1 ? 'its label does' : 'their labels do'} not
						warn people. Turn on Hazard icon to print the warning triangle.
					</p>
				</Alert>
			{/if}
			{#if showQr && !qrFits}
				<Alert class="mb-4"><p>QR codes are left off these labels because they are under {MIN_QR_LABEL_MM} mm high, too small to scan with a phone.</p></Alert>
			{:else if qrOn && data.objects.length}
				{#if !data.web.websiteOn}
					<Alert variant="warning" class="mb-4">
						<TriangleAlert />
						<p>
							The public website is turned off, so the QR codes will not open anything until it is turned on and published. The labels still work: each QR code
							keeps pointing at the object's future page.
						</p>
					</Alert>
				{:else if data.web.notOnSite}
					<Alert variant="warning" class="mb-4">
						<TriangleAlert />
						<p>
							{data.web.notOnSite} of these objects {data.web.notOnSite === 1 ? 'is' : 'are'} not on the website (only accessioned, Public objects are published), so
							{data.web.notOnSite === 1 ? 'its QR code' : 'their QR codes'} will not open until {data.web.notOnSite === 1 ? 'it is' : 'they are'} made Public and the website is published.
						</p>
					</Alert>
				{/if}
				{#if !data.web.siteUrlSet}
					<p class="mb-4 text-sm text-muted-foreground">
						QR codes link to <span class="font-mono">{data.web.base}</span>. If the website has its own address, {data.isAdmin ? 'set it in' : 'an Admin can set it in'}
						{#if data.isAdmin}<a class="underline" href="/admin/settings/website">Settings, Website</a>{:else}Settings, Website{/if} before printing.
					</p>
				{/if}
			{/if}
			{#if data.objects.length === 0}
				<div class="rounded-xl border bg-card p-8 text-center shadow-xs">
					<p class="font-medium">No objects to print</p>
					<p class="mt-1 text-sm text-muted-foreground">Open an object and choose Print label, or select objects on the Objects page and choose Print labels.</p>
					<Button class="mt-4" variant="outline" href="/admin/objects">Go to Objects</Button>
				</div>
			{:else}
				<p class="mb-4 text-sm text-muted-foreground">
					Print at <strong>100% (actual size)</strong> with margins set to none, and test on plain paper first by holding it against a label sheet.
					{#if data.isAdmin}Sheets, defaults and printer adjustment are in <a class="underline" href="/admin/settings/labels">Settings, Labels</a>.{/if}
				</p>
			{/if}
		</div>

		<div class="overflow-x-auto print:overflow-visible">
			{#each sheets as si (si)}
				<section
					class="label-sheet relative mx-auto mb-6 bg-white text-black shadow-md print:mb-0 print:shadow-none"
					style="width:{page.width}mm;height:{page.height}mm"
					aria-label="Sheet {si + 1}"
				>
					{#if si === 0}
						{#each Array.from({ length: safeSkip }) as _, k (k)}
							{@const p = placeLabels(sheet, 1, k)[0]}
							<div class="label-skipped absolute print:hidden" style="left:{p.x}mm;top:{p.y}mm;width:{sheet.width}mm;height:{sheet.height}mm"></div>
						{/each}
					{/if}
					{#each places as p, i (i)}
						{#if p.sheet === si}
							{@const o = items[i]}
							{@const bc = barcode(o.objectNumber)}
							<div
								class="label absolute flex overflow-hidden"
								style="left:{p.x + data.settings.nudgeX}mm;top:{p.y + data.settings.nudgeY}mm;width:{sheet.width}mm;height:{sheet.height}mm;padding:{pad}mm;font-size:{font}mm;line-height:1.15"
							>
								{#if hazardOn && o.hazardous}
									<div class="shrink-0 self-center" style="width:{hazardW}mm;height:{hazardW / HAZARD_ICON_RATIO}mm;margin-right:{hazardGap}mm">{@html hazardSvg}</div>
								{/if}
								{#if qrOn}
									<div class="shrink-0 self-center" style="width:{qrFor(o.hazardous)}mm;height:{qrFor(o.hazardous)}mm;margin-right:{qrGap}mm">{@html qr(o.objectNumber)}</div>
								{/if}
								<div class="flex min-w-0 flex-1 flex-col">
									{#if showTitle}
										<p class="label-title shrink-0 font-semibold" style="-webkit-line-clamp:{titleLines};line-clamp:{titleLines}">{o.title}</p>
									{/if}
									<div class="flex min-h-0 flex-1 items-center justify-center" style="padding:{font * 0.25}mm 0">
										{#if bc.svg}
											<div style="width:{barWidth(bc.modules, o.hazardous)}mm;height:100%">{@html bc.svg}</div>
										{:else}
											<span class="text-[0.8em]">No barcode: number has unusual characters</span>
										{/if}
									</div>
									<p class="flex shrink-0 justify-between gap-2 font-mono" style="font-size:0.9em">
										<span>{o.objectNumber}</span>
										{#if showAccession && o.accessionNumber}<span class="truncate">{o.accessionNumber}</span>{/if}
									</p>
								</div>
							</div>
						{/if}
					{/each}
				</section>
			{/each}
		</div>
	</main>
</div>

<style>
	.label-title {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	@media screen {
		.label {
			outline: 0.2mm dashed #c4c4c4;
			border-radius: 1.5mm;
		}
		.label-skipped {
			background: repeating-linear-gradient(45deg, #f1f1f1 0 2mm, #e4e4e4 2mm 4mm);
			border-radius: 1.5mm;
		}
	}
	@media print {
		.label-sheet {
			break-after: page;
			overflow: hidden;
		}
		.label-sheet:last-child {
			break-after: auto;
		}
		:global(body) {
			background: #fff !important;
			-webkit-print-color-adjust: exact;
			print-color-adjust: exact;
		}
		:global([data-sonner-toaster]) {
			display: none !important;
		}
	}
</style>
