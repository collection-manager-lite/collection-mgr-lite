<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { formatDate } from '#lib/format.ts';
	import { PAGE_SIZES } from '#lib/table.ts';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	let { data } = $props();
	// Local copy for editing; the $effect below resets it after each save.
	// svelte-ignore state_referenced_locally
	let r = $state(structuredClone(data.regional));
	// svelte-ignore state_referenced_locally
	let n = $state(structuredClone(data.numbering));
	// svelte-ignore state_referenced_locally
	let rec = $state(structuredClone(data.records));
	$effect(() => {
		r = structuredClone(data.regional);
		n = structuredClone(data.numbering);
		rec = structuredClone(data.records);
	});
	let busy = $state(false);
	const today = new Date();
	const sample = $derived(`${n.objectPrefix}${'1'.padStart(Number(n.objectDigits), '0')}`);
	const reset = () => {
		r = structuredClone(data.regional);
		n = structuredClone(data.numbering);
		rec = structuredClone(data.records);
	};
</script>

<PageHeader title="Defaults and numbering" description="How dates, measurements and money are shown, and how objects are numbered." helpTopic="settings-defaults" />

<form method="POST" action="?/save" use:enhance={withToast({ setBusy: (v) => (busy = v) })} class="grid gap-6">
	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<div>
			<h2 class="text-lg font-semibold">Regional defaults</h2>
			<p class="text-sm text-muted-foreground">Stored values do not change when you change these; only how they are shown.</p>
		</div>
		<div class="grid gap-4 md:grid-cols-3">
			<div class="grid gap-2">
				<Label for="units">Units</Label>
				<NativeSelect class="w-full" id="units" name="units" bind:value={r.units}>
					<option value="metric">Metric (mm, cm, kg)</option>
					<option value="imperial">Imperial (in, lb)</option>
				</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="dateFormat">Date format</Label>
				<NativeSelect class="w-full" id="dateFormat" name="dateFormat" bind:value={r.dateFormat}>
					{#each ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'D MMM YYYY'] as const as f (f)}
						<option value={f}>{f} ({formatDate(today, f, r.timeZone)})</option>
					{/each}
				</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="weekStart">Weeks start on</Label>
				<NativeSelect class="w-full" id="weekStart" name="weekStart" bind:value={r.weekStart}>
					<option value={1}>Monday</option>
					<option value={0}>Sunday</option>
					<option value={6}>Saturday</option>
				</NativeSelect>
				<p class="text-xs text-muted-foreground">The first column in the calendar when choosing a date.</p>
			</div>
			<div class="grid gap-2">
				<Label for="timeZone">Time zone</Label>
				<NativeSelect class="w-full" id="timeZone" name="timeZone" bind:value={r.timeZone}>
					{#each data.timeZones as tz (tz)}<option value={tz}>{tz}</option>{/each}
				</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="currency">Currency for valuations</Label>
				<NativeSelect class="w-full" id="currency" name="currency" bind:value={r.currency}>
					{#each data.currencies as [code, name] (code)}<option value={code}>{code}, {name}</option>{/each}
				</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="uploadLimitMb">Upload limit per file</Label>
				<div class="flex items-center gap-2"><Input id="uploadLimitMb" name="uploadLimitMb" type="number" min={1} bind:value={r.uploadLimitMb} class="w-28" /> MB</div>
			</div>
		</div>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<div>
			<h2 class="text-lg font-semibold">Numbering</h2>
			<p class="text-sm text-muted-foreground">Every object gets a permanent object number when it is first received. Accessioned objects also get an accession number.</p>
		</div>
		<div class="grid gap-4 md:grid-cols-2">
			<div class="grid gap-2">
				<Label for="objectPrefix">Object number prefix</Label>
				<Input id="objectPrefix" name="objectPrefix" bind:value={n.objectPrefix} maxlength={12} />
				<p class="text-xs text-muted-foreground">First number: <code class="rounded bg-muted px-1">{sample}</code></p>
			</div>
			<div class="grid gap-2">
				<Label for="objectDigits">Digits</Label>
				<NativeSelect class="w-full" id="objectDigits" name="objectDigits" bind:value={n.objectDigits}>
					{#each [4, 5, 6, 7, 8] as d (d)}<option value={d}>{d} ({'123'.padStart(d, '0')})</option>{/each}
				</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="receiptPrefix">Receipt number prefix</Label>
				<Input id="receiptPrefix" name="receiptPrefix" bind:value={n.receiptPrefix} maxlength={12} />
				<p class="text-xs text-muted-foreground">Each Object entry gets a receipt number, for example <code class="rounded bg-muted px-1">{n.receiptPrefix}{'1'.padStart(Number(n.receiptDigits), '0')}</code>.</p>
			</div>
			<div class="grid gap-2">
				<Label for="receiptDigits">Receipt digits</Label>
				<NativeSelect class="w-full" id="receiptDigits" name="receiptDigits" bind:value={n.receiptDigits}>
					{#each [4, 5, 6, 7, 8] as d (d)}<option value={d}>{d} ({'42'.padStart(d, '0')})</option>{/each}
				</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="loanOutPrefix">Loan out prefix</Label>
				<Input id="loanOutPrefix" name="loanOutPrefix" bind:value={n.loanOutPrefix} maxlength={12} required />
				<p class="text-xs text-muted-foreground">Loans out are numbered <code class="rounded bg-muted px-1">{n.loanOutPrefix}{'1'.padStart(Number(n.loanDigits), '0')}</code>, loans in <code class="rounded bg-muted px-1">{n.loanInPrefix}{'1'.padStart(Number(n.loanDigits), '0')}</code>.</p>
			</div>
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="grid gap-2">
					<Label for="loanInPrefix">Loan in prefix</Label>
					<Input id="loanInPrefix" name="loanInPrefix" bind:value={n.loanInPrefix} maxlength={12} required />
				</div>
				<div class="grid gap-2">
					<Label for="loanDigits">Loan digits</Label>
					<NativeSelect class="w-full" id="loanDigits" name="loanDigits" bind:value={n.loanDigits}>
						{#each [4, 5, 6, 7, 8] as d (d)}<option value={d}>{d}</option>{/each}
					</NativeSelect>
				</div>
			</div>
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="grid gap-2">
					<Label for="stocktakePrefix">Stocktake prefix</Label>
					<Input id="stocktakePrefix" name="stocktakePrefix" bind:value={n.stocktakePrefix} maxlength={12} required />
					<p class="text-xs text-muted-foreground">Stocktakes are numbered <code class="rounded bg-muted px-1">{n.stocktakePrefix}{'1'.padStart(Number(n.stocktakeDigits), '0')}</code>.</p>
				</div>
				<div class="grid gap-2">
					<Label for="stocktakeDigits">Stocktake digits</Label>
					<NativeSelect class="w-full" id="stocktakeDigits" name="stocktakeDigits" bind:value={n.stocktakeDigits}>
						{#each [4, 5, 6, 7, 8] as d (d)}<option value={d}>{d}</option>{/each}
					</NativeSelect>
				</div>
			</div>
			<div class="grid gap-2">
				<Label for="accessionFormat">Accession number format</Label>
				<NativeSelect class="w-full" id="accessionFormat" disabled value="year.acquisition.item"><option value="year.acquisition.item">Year.Acquisition.Item</option></NativeSelect>
				<p class="text-xs text-muted-foreground">For example <code class="rounded bg-muted px-1">{today.getFullYear()}.18.4</code>; parts of an object add a letter, <code class="rounded bg-muted px-1">{today.getFullYear()}.18.4a</code>.</p>
			</div>
		</div>
		<Alert variant="warning"><TriangleAlert />Changing the prefix only affects new objects. Existing object numbers never change, and imported accession numbers are kept as they are.</Alert>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<div>
			<h2 class="text-lg font-semibold">New records</h2>
		</div>
		<div class="grid gap-4 md:grid-cols-2">
			<div class="grid gap-2">
				<Label for="defaultVisibility">Visibility of new records</Label>
				<NativeSelect class="w-full" id="defaultVisibility" name="defaultVisibility" bind:value={rec.defaultVisibility}>
					<option value="private">Private (staff only)</option>
					<option value="public">Public</option>
				</NativeSelect>
				<p class="text-xs text-muted-foreground">Private is safest: nothing is published until someone chooses to. Restricted needs a reason, so it is set on each record.</p>
			</div>
			<div class="grid gap-2">
				<Label for="waitingDays">Flag entries waiting longer than</Label>
				<div class="flex items-center gap-2"><Input id="waitingDays" name="waitingDays" type="number" min={1} max={365} bind:value={rec.waitingDays} class="w-28" /> days</div>
			</div>
			<div class="grid gap-2">
				<Label for="valuationYears">Flag valuations older than</Label>
				<div class="flex items-center gap-2"><Input id="valuationYears" name="valuationYears" type="number" min={1} max={50} bind:value={rec.valuationYears} class="w-28" /> years</div>
				<p class="text-xs text-muted-foreground">Shown on the Cataloguing card so insurance values are kept up to date.</p>
			</div>
			<div class="grid gap-2">
				<Label for="pageSize">Rows per page in tables</Label>
				<NativeSelect class="w-28" id="pageSize" name="pageSize" bind:value={rec.pageSize}>
					{#each PAGE_SIZES as size (size)}<option value={size}>{size}</option>{/each}
				</NativeSelect>
				<p class="text-xs text-muted-foreground">Where a table starts. Each person can pick their own number under any table, and it is remembered for them.</p>
			</div>
			<div class="grid gap-2">
				<Label for="countCacheSeconds">Refresh dashboard and API counts every</Label>
				<div class="flex items-center gap-2"><Input id="countCacheSeconds" name="countCacheSeconds" type="number" min={0} max={3600} bind:value={rec.countCacheSeconds} class="w-28" /> seconds</div>
				<p class="text-xs text-muted-foreground">Counting a large collection takes time, so the dashboard numbers and the open API totals are reused for this long. Records themselves are always current. 0 counts every time.</p>
			</div>
		</div>
	</section>

	<div class="flex justify-end gap-2">
		<Button variant="outline" onclick={reset}>Cancel</Button>
		<Button type="submit" disabled={busy}>Save defaults</Button>
	</div>
</form>
