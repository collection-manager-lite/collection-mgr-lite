<script lang="ts">
	import { layoutColumns, longDay, minutesOf, WEEKDAYS_SHORT, weekdayOf } from '#lib/roster.ts';
	import { cn } from '#lib/utils.ts';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { clashText, type RosterBlock, type RosterEntry } from './types';

	/**
	 * Week and Day views: one column per day with the hours down the side. Ported from Rosty's
	 * calendar view (side by side columns for overlapping duties), redrawn with Tailwind.
	 */
	let {
		days,
		entries,
		blocks,
		today,
		startHour,
		endHour,
		manager,
		onentry,
		onadd
	}: {
		days: string[];
		entries: RosterEntry[];
		blocks: RosterBlock[];
		today: string;
		startHour: number;
		endHour: number;
		manager: boolean;
		onentry: (e: RosterEntry) => void;
		onadd: (day: string, time?: string) => void;
	} = $props();

	const SLOT_PX = 48;
	// Widen the hours to fit any entry or unavailable time outside the usual day.
	const range = $derived.by(() => {
		let lo = startHour * 60;
		let hi = endHour * 60;
		for (const e of entries) {
			lo = Math.min(lo, minutesOf(e.start));
			hi = Math.max(hi, minutesOf(e.end));
		}
		for (const b of blocks) {
			if (b.allDay) continue;
			lo = Math.min(lo, minutesOf(b.start));
			hi = Math.max(hi, b.end === '24:00' ? 1440 : minutesOf(b.end));
		}
		lo = Math.floor(lo / 60) * 60;
		hi = Math.min(1440, Math.ceil(hi / 60) * 60);
		if (hi <= lo) hi = lo + 60;
		return { lo, hi };
	});
	const hours = $derived(Array.from({ length: (range.hi - range.lo) / 60 }, (_, i) => range.lo / 60 + i));
	const height = $derived(((range.hi - range.lo) / 60) * SLOT_PX);
	const allDay = $derived(blocks.filter((b) => b.allDay));
	const y = (min: number) => ((min - range.lo) / 60) * SLOT_PX;

	type Item = { id: string; start: number; end: number; entry?: RosterEntry; block?: RosterBlock };
	function itemsFor(day: string) {
		const items: Item[] = [
			...entries.filter((e) => e.day === day).map((e) => ({ id: `e${e.id}`, start: minutesOf(e.start), end: minutesOf(e.end), entry: e })),
			...blocks
				.filter((b) => b.day === day && !b.allDay)
				.map((b) => ({ id: `u${b.id}-${b.start}`, start: minutesOf(b.start), end: b.end === '24:00' ? 1440 : minutesOf(b.end), block: b }))
		];
		return { items, layout: layoutColumns(items) };
	}

	function slotClick(ev: MouseEvent, day: string) {
		if (!manager || ev.target !== ev.currentTarget) return;
		const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
		const min = range.lo + Math.floor(((ev.clientY - rect.top) / SLOT_PX) * 2) * 30;
		const h = String(Math.floor(min / 60)).padStart(2, '0');
		onadd(day, `${h}:${String(min % 60).padStart(2, '0')}`);
	}
</script>

<div class="overflow-x-auto rounded-xl border bg-card shadow-xs">
	<div class={cn(days.length > 1 && 'min-w-[720px]')}>
		<div class="sticky top-0 z-10 flex border-b bg-muted/60">
			<div class="w-14 shrink-0"></div>
			{#each days as day (day)}
				<div class={cn('flex-1 border-l px-1 py-2 text-center text-sm', day === today && 'font-semibold text-primary')}>
					{#if days.length > 1}
						<a href="?view=day&date={day}" class="hover:underline" title={longDay(day)}>{WEEKDAYS_SHORT[weekdayOf(day)]} {Number(day.slice(8, 10))}</a>
					{:else}
						{longDay(day)}
					{/if}
				</div>
			{/each}
		</div>
		{#if allDay.length}
			<div class="flex border-b">
				<div class="w-14 shrink-0 py-1 pr-2 text-right text-[11px] text-muted-foreground">All day</div>
				{#each days as day (day)}
					<div class="flex min-w-0 flex-1 flex-col gap-0.5 border-l p-0.5">
						{#each allDay.filter((b) => b.day === day) as b (b.id + b.day)}
							<span class="unavailable truncate rounded px-1.5 py-0.5 text-[11px] text-muted-foreground" title="{b.personName} unavailable{b.reason ? `: ${b.reason}` : ''}">{b.personName} unavailable</span>
						{/each}
					</div>
				{/each}
			</div>
		{/if}
		<div class="flex" style="height:{height}px">
			<div class="relative w-14 shrink-0">
				{#each hours as h, i (h)}
					<span class="absolute right-2 text-[11px] text-muted-foreground" style="top:{i * SLOT_PX - 7}px">{i === 0 ? '' : `${String(h).padStart(2, '0')}:00`}</span>
				{/each}
			</div>
			{#each days as day (day)}
				{@const { items, layout } = itemsFor(day)}
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
				<div class={cn('relative flex-1 border-l', day === today && 'bg-primary/5', manager && 'cursor-copy')} onclick={(ev) => slotClick(ev, day)}>
					{#each hours as h, i (h)}
						<div class="pointer-events-none absolute inset-x-0 border-t border-border/60" style="top:{i * SLOT_PX}px"></div>
					{/each}
					{#each items as it (it.id)}
						{@const pos = layout.get(it.id) ?? { col: 0, cols: 1 }}
						{@const style = `top:${y(it.start)}px;height:${Math.max(y(it.end) - y(it.start), 22)}px;left:calc(${(pos.col / pos.cols) * 100}% + 2px);width:calc(${100 / pos.cols}% - 4px)`}
						{#if it.entry}
							{@const e = it.entry}
							{@const clash = clashText(e)}
							<button
								type="button"
								{style}
								onclick={() => onentry(e)}
								class={cn(
									'absolute flex flex-col justify-start overflow-hidden rounded-md border px-1.5 py-1 text-left text-[11px] leading-tight shadow-xs transition hover:brightness-95',
									e.mine ? 'border-primary bg-primary text-primary-foreground' : 'border-primary/30 bg-primary/10 text-foreground',
									clash && 'ring-2 ring-amber-500'
								)}
								title="{e.dutyName}: {e.personName}, {e.start} to {e.end}{e.note ? `\n${e.note}` : ''}{clash ? `\n${clash}` : ''}"
							>
								<span class="flex items-start gap-1">
									<span class="min-w-0 flex-1">
										<span class="block truncate font-semibold">{e.dutyName}</span>
										<span class="block truncate">{e.personName}</span>
										<span class="block truncate opacity-80">{e.start} to {e.end}</span>
									</span>
									{#if clash}<TriangleAlert class="size-3.5 shrink-0 text-amber-500" aria-label={clash} />{/if}
								</span>
							</button>
						{:else if it.block}
							{@const b = it.block}
							<div {style} class="unavailable pointer-events-none absolute overflow-hidden rounded-md border border-dashed px-1.5 py-1 text-[11px] leading-tight text-muted-foreground" title="{b.personName} unavailable{b.reason ? `: ${b.reason}` : ''}">
								<span class="block truncate font-medium">{b.personName}</span>
								<span class="block truncate">Unavailable</span>
							</div>
						{/if}
					{/each}
				</div>
			{/each}
		</div>
	</div>
</div>

<style>
	:global(.unavailable) {
		background: repeating-linear-gradient(135deg, var(--color-muted) 0 6px, transparent 6px 12px);
	}
</style>
