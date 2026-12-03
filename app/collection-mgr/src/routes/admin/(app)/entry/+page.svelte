<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import DecisionDialog from '#lib/components/records/decision-dialog.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import LinkTabs from '#lib/components/records/link-tabs.svelte';
	import Pager from '#lib/components/records/pager.svelte';
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Table from '#lib/components/ui/table/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { daysSince, formatDay } from '#lib/format.ts';
	import { Selection } from '#lib/selection.svelte.ts';
	import Clock from '@lucide/svelte/icons/clock';
	import Plus from '@lucide/svelte/icons/plus';

	let { data } = $props();
	const sel = new Selection();
	let deciding = $state<number[]>([]);
	let decideOpen = $state(false);
	const rowIds = $derived(data.list.rows.map((r) => r.id));

	let q = $state(page.url.searchParams.get('q') ?? '');
	function setParam(key: string, value: string) {
		const u = new URL(page.url.href);
		if (value) u.searchParams.set(key, value);
		else u.searchParams.delete(key);
		u.searchParams.delete('page');
		goto(u.pathname + u.search, { reset: false });
	}
	function decideOn(idsToDecide: number[]) {
		deciding = idsToDecide;
		decideOpen = true;
	}
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { label: 'Stage 1' }]} />
<PageHeader title="Object entry" description="New arrivals wait here until you accept them into the collection or return them." helpTopic="stage-object-entry">
	{#snippet actions()}
		<Button variant="outline" href="/admin/import">Import CSV</Button>
		<Button href="/admin/entry/new"><Plus /> Record a new entry</Button>
	{/snippet}
</PageHeader>

<IntroBanner id="entry">
	Record everything that comes through the door here, even if you are not sure you will keep it. Each object gets a permanent object
	number straight away.
</IntroBanner>

{#if data.counts.waiting > 0}
	<Alert variant="warning" class="mb-4">
		<Clock />
		<p>
			<strong>{data.counts.waiting} {data.counts.waiting === 1 ? 'entry has' : 'entries have'} waited more than {data.display.waitingDays} days.</strong>
			Review them or contact the owner.
			{#if data.waitingOnly}
				<a href="?" class="underline">Show all</a>
			{:else}
				<a href="?waiting=1" class="underline">Show only these</a>
			{/if}
		</p>
	</Alert>
{/if}

<div class="rounded-xl border bg-card shadow-xs">
	<div class="border-b px-4 pt-3">
		<LinkTabs
			value={data.tab}
			items={[
				{ value: 'all', label: `All waiting (${data.counts.all})` },
				{ value: 'received', label: `Received (${data.counts.received})` },
				{ value: 'review', label: `Under review (${data.counts.review})` }
			]}
		/>
	</div>
	<div class="flex flex-wrap gap-2 border-b p-4">
		<form class="min-w-48 flex-1" onsubmit={(e) => (e.preventDefault(), setParam('q', q))}>
			<Input type="search" bind:value={q} placeholder="Search by number, title or owner" aria-label="Search" />
		</form>
		<NativeSelect value={data.sort} onchange={(e) => setParam('sort', e.currentTarget.value)} aria-label="Sort">
			<option value="oldest">Oldest first</option>
			<option value="newest">Newest first</option>
		</NativeSelect>
	</div>

	{#if sel.count > 0}
		<div class="flex flex-wrap items-center gap-2 border-b bg-accent/50 px-4 py-2.5 text-sm">
			<span class="font-medium">{sel.count} selected</span>
			<form method="POST" action="?/review" use:enhance={withToast({ onSuccess: () => sel.clear() })}>
				{#each sel.ids as id (id)}<input type="hidden" name="ids" value={id} />{/each}
				<Button type="submit" variant="outline" size="sm">Start review</Button>
			</form>
			<Button variant="outline" size="sm" onclick={() => decideOn(sel.ids)}>Approve or decline</Button>
			<Button variant="ghost" size="sm" onclick={() => sel.clear()}>Clear</Button>
		</div>
	{/if}

	{#if data.list.rows.length === 0}
		<EmptyState title={data.q || data.waitingOnly ? 'Nothing matches' : 'Nothing is waiting'}>
			{#snippet children()}
				{#if data.q || data.waitingOnly}Try another search, or clear the filters.{:else}When something arrives, record it here. It gets an object
					number and waits until you decide whether to keep it.{/if}
			{/snippet}
			{#snippet actions()}
				<Button href="/admin/entry/new"><Plus /> Record a new entry</Button>
			{/snippet}
		</EmptyState>
	{:else}
		<!-- Desktop and tablet: table. Phone: tappable rows. -->
		<div class="hidden md:block">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head class="w-10">
							<Checkbox
								checked={sel.allOn(rowIds)}
								indeterminate={sel.someOn(rowIds)}
								onCheckedChange={(v) => sel.setAll(rowIds, !!v)}
								aria-label="Select all on this page"
							/>
						</Table.Head>
						<Table.Head>Object number</Table.Head>
						<Table.Head>Title</Table.Head>
						<Table.Head>From</Table.Head>
						<Table.Head>Received</Table.Head>
						<Table.Head>Status</Table.Head>
						<Table.Head>Waiting</Table.Head>
						<Table.Head><span class="sr-only">Actions</span></Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each data.list.rows as r (r.id)}
						{@const days = daysSince(r.entryDate, data.display.timeZone)}
						<Table.Row>
							<Table.Cell>
								<Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" />
							</Table.Cell>
							<Table.Cell class="font-medium"><a href="/admin/objects/{r.objectNumber}" class="hover:underline">{r.objectNumber}</a></Table.Cell>
							<Table.Cell class="max-w-72 truncate"><a href="/admin/objects/{r.objectNumber}" class="hover:underline">{r.title}</a></Table.Cell>
							<Table.Cell class="max-w-48 truncate">{r.partyName ?? 'Not recorded'}</Table.Cell>
							<Table.Cell>{formatDay(r.entryDate, data.display.dateFormat)}</Table.Cell>
							<Table.Cell><StatusBadge status={r.status} decision={r.decision} /></Table.Cell>
							<Table.Cell class={days !== null && days > data.display.waitingDays ? 'font-semibold text-warning' : ''}>
								{days === null ? '' : days === 1 ? '1 day' : `${days} days`}
							</Table.Cell>
							<Table.Cell class="text-right">
								{#if r.status === 'received'}
									<form method="POST" action="?/review" use:enhance={withToast()}>
										<input type="hidden" name="ids" value={r.id} />
										<Button type="submit" variant="outline" size="sm">Start review</Button>
									</form>
								{:else}
									<Button variant="outline" size="sm" onclick={() => decideOn([r.id])}>Decide</Button>
								{/if}
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
		<ul class="divide-y md:hidden">
			{#each data.list.rows as r (r.id)}
				{@const days = daysSince(r.entryDate, data.display.timeZone)}
				<li class="flex items-start gap-3 px-4 py-3">
					<Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" class="mt-1" />
					<a href="/admin/objects/{r.objectNumber}" class="min-w-0 flex-1">
						<span class="block truncate font-medium">{r.title}</span>
						<span class="block text-sm text-muted-foreground">{r.objectNumber}, from {r.partyName ?? 'not recorded'}</span>
						<span class="mt-1 flex items-center gap-2 text-sm">
							<StatusBadge status={r.status} decision={r.decision} />
							<span class={days !== null && days > data.display.waitingDays ? 'font-semibold text-warning' : 'text-muted-foreground'}
								>{days} days</span
							>
						</span>
					</a>
				</li>
			{/each}
		</ul>
		<Pager page={data.list.page} pages={data.list.pages} total={data.list.total} pageSize={data.list.pageSize} />
	{/if}
</div>

<DecisionDialog bind:open={decideOpen} ids={deciding} ondone={() => sel.clear()} />
