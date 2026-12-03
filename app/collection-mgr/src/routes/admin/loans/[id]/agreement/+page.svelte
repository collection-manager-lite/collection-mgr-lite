<script lang="ts">
	import { page as appPage } from '$app/state';
	import { HelpButton } from '#lib/components/help/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { formatDay, formatMoney, type DateFormat } from '#lib/format.ts';
	import { describeSize } from '#lib/units.ts';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Printer from '@lucide/svelte/icons/printer';

	let { data } = $props();
	const ln = $derived(data.loan);
	const p = $derived(data.party);
	const out = $derived(ln.direction === 'out');
	const day = (v: string | null) => (v ? formatDay(v, data.dateFormat as DateFormat) : '');
	const lender = $derived(out ? { name: data.org.name, address: null as string | null, email: null as string | null, phone: null as string | null } : p);
	const borrower = $derived(out ? p : { name: data.org.name, address: null as string | null, email: null as string | null, phone: null as string | null });

	async function print() {
		const body = new FormData();
		fetch('?/printed', { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } }).catch(() => {});
		window.print();
	}
</script>

<svelte:head>
	<title>{data.title} {ln.loanNumber} · {appPage.data.brand?.appName || 'Collection Mgr - Lite'}</title>
	{@html `<style>@page{size:A4;margin:16mm 15mm}</style>`}
</svelte:head>

<div class="min-h-screen bg-muted/40 print:min-h-0 print:bg-white">
	<header class="sticky top-0 z-10 border-b bg-card print:hidden">
		<div class="mx-auto flex max-w-4xl flex-wrap items-center gap-3 px-4 py-3 sm:px-8">
			<Button variant="ghost" size="sm" href="/admin/loans/{ln.id}"><ArrowLeft /> Back</Button>
			<div class="min-w-0 flex-1">
				<h1 class="text-xl font-semibold tracking-tight">Print agreement</h1>
				<p class="text-sm text-muted-foreground">Print it on paper or choose Save as PDF in the print window. Change the standard terms in Settings, Loans.</p>
			</div>
			<HelpButton helpTopic="loan-agreement" />
			<Button onclick={print}><Printer /> Print</Button>
		</div>
	</header>

	<main class="mx-auto my-6 max-w-4xl bg-white px-8 py-10 text-[13px] leading-relaxed text-black shadow-md sm:px-12 print:m-0 print:max-w-none print:p-0 print:shadow-none">
		<div class="flex items-start justify-between gap-6 border-b border-black/20 pb-4">
			<div>
				<p class="text-xs tracking-wide text-black/60 uppercase">{data.org.name}</p>
				<h2 class="mt-1 text-2xl font-semibold">{data.title}</h2>
				<p class="mt-1">{out ? 'Loan out' : 'Loan in'} <span class="font-mono font-semibold">{ln.loanNumber}</span></p>
			</div>
			{#if data.org.hasLogo}<img src="/admin/branding/logo/light?v={appPage.data.brand?.version ?? ''}" alt="{data.org.name} logo" class="max-h-16 max-w-40 object-contain" />{/if}
		</div>

		<section class="mt-5 grid grid-cols-2 gap-6">
			{#each [{ role: 'Lender', who: lender }, { role: 'Borrower', who: borrower }] as side (side.role)}
				<div>
					<h3 class="text-xs font-semibold tracking-wide text-black/60 uppercase">{side.role}</h3>
					<p class="mt-1 font-semibold">{side.who.name}</p>
					{#if side.who.address}<p class="whitespace-pre-line">{side.who.address}</p>{/if}
					{#if side.who.email}<p>{side.who.email}</p>{/if}
					{#if side.who.phone}<p>{side.who.phone}</p>{/if}
					{#if side.who === p && ln.contactName}<p>Contact: {ln.contactName}</p>{/if}
				</div>
			{/each}
		</section>

		<section class="mt-5">
			<table class="w-full border-collapse">
				<tbody>
					{#if ln.purpose}<tr><th class="w-44 border-b border-black/10 py-1.5 pr-3 text-left align-top font-medium">Purpose</th><td class="border-b border-black/10 py-1.5">{ln.purpose}</td></tr>{/if}
					{#if ln.venue}<tr><th class="border-b border-black/10 py-1.5 pr-3 text-left align-top font-medium">Venue</th><td class="border-b border-black/10 py-1.5">{ln.venue}</td></tr>{/if}
					<tr><th class="w-44 border-b border-black/10 py-1.5 pr-3 text-left align-top font-medium">Loan period</th><td class="border-b border-black/10 py-1.5">{ln.startDate ? day(ln.startDate) : 'To be agreed'} to {ln.dueDate ? day(ln.dueDate) : 'to be agreed'}</td></tr>
					<tr>
						<th class="border-b border-black/10 py-1.5 pr-3 text-left align-top font-medium">Insurance value</th>
						<td class="border-b border-black/10 py-1.5">{ln.insuranceValue !== null && ln.insuranceCurrency ? formatMoney(ln.insuranceValue, ln.insuranceCurrency) : 'Not stated'}{ln.insuranceNote ? `. ${ln.insuranceNote}` : ''}</td>
					</tr>
					{#if !out && ln.creditLine}<tr><th class="border-b border-black/10 py-1.5 pr-3 text-left align-top font-medium">Credit line</th><td class="border-b border-black/10 py-1.5">{ln.creditLine}</td></tr>{/if}
				</tbody>
			</table>
		</section>

		<section class="mt-6">
			<h3 class="text-base font-semibold">Objects ({data.objects.length})</h3>
			{#if data.objects.length}
				<table class="mt-2 w-full border-collapse text-[12px]">
					<thead>
						<tr class="border-b border-black/40 text-left">
							<th class="py-1.5 pr-2 font-medium">Number</th>
							<th class="py-1.5 pr-2 font-medium">Object</th>
							<th class="py-1.5 pr-2 font-medium">Size</th>
							<th class="py-1.5 font-medium">Condition</th>
						</tr>
					</thead>
					<tbody>
						{#each data.objects as ob (ob.id)}
							<tr class="border-b border-black/10 align-top" style="break-inside: avoid">
								<td class="py-1.5 pr-2 font-mono whitespace-nowrap">{ob.accessionNumber ?? ob.objectNumber}{#if ob.accessionNumber}<br /><span class="text-black/60">{ob.objectNumber}</span>{/if}</td>
								<td class="py-1.5 pr-2"><span class="font-medium">{ob.title}</span>{#if ob.maker || ob.dateMade}<br /><span class="text-black/70">{[ob.maker, ob.dateMade].filter(Boolean).join(', ')}</span>{/if}</td>
								<td class="py-1.5 pr-2">{describeSize(ob, data.units)}{ob.dimensionsNote ? ` ${ob.dimensionsNote}` : ''}</td>
								<td class="py-1.5">{ob.condition ?? ''}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{:else}
				<p class="mt-2 text-black/60">No objects have been added to this loan yet.</p>
			{/if}
		</section>

		{#if data.conditions}
			<section class="mt-6" style="break-inside: avoid">
				<h3 class="text-base font-semibold">Conditions of this loan</h3>
				<div class="agreement-text mt-1">{@html data.conditions}</div>
			</section>
		{/if}

		{#if data.terms}
			<section class="mt-6">
				<h3 class="text-base font-semibold">Terms</h3>
				<div class="agreement-text mt-1">{@html data.terms}</div>
			</section>
		{/if}

		<section class="mt-10 grid grid-cols-2 gap-10" style="break-inside: avoid">
			{#each ['For the lender', 'For the borrower'] as who (who)}
				<div>
					<h3 class="text-xs font-semibold tracking-wide text-black/60 uppercase">{who}</h3>
					<div class="mt-10 border-b border-black"></div>
					<p class="mt-1 text-black/70">Signature</p>
					<div class="mt-8 border-b border-black"></div>
					<p class="mt-1 text-black/70">Name and position</p>
					<div class="mt-8 border-b border-black"></div>
					<p class="mt-1 text-black/70">Date</p>
				</div>
			{/each}
		</section>
		{#if data.org.footer}<p class="mt-10 border-t border-black/20 pt-3 text-[11px] text-black/60">{data.org.footer}</p>{/if}
	</main>
</div>

<style>
	.agreement-text :global(p) {
		margin: 0.4em 0;
	}
	.agreement-text :global(ol),
	.agreement-text :global(ul) {
		margin: 0.4em 0;
		padding-left: 1.4em;
	}
	.agreement-text :global(ol) {
		list-style: decimal;
	}
	.agreement-text :global(ul) {
		list-style: disc;
	}
	.agreement-text :global(li) {
		margin: 0.25em 0;
	}
</style>
