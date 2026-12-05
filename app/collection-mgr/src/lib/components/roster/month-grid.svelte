<script lang="ts">
	import { eachDay, WEEKDAYS_SHORT, weekdayOf } from '#lib/roster.ts';
	import { cn } from '#lib/utils.ts';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { clashText, firstName, type RosterBlock, type RosterEntry } from './types';

	/** Month view: a grid of weeks with up to three duties a day and a link to the rest. */
	let {
		from,
		to,
		month,
		entries,
		blocks,
		today,
		manager,
		onentry,
		onadd
	}: {
		from: string;
		to: string;
		/** YYYY-MM of the month shown; days outside it are dimmed. */
		month: string;
		entries: RosterEntry[];
		blocks: RosterBlock[];
		today: string;
		manager: boolean;
		onentry: (e: RosterEntry) => void;
		onadd: (day: string) => void;
	} = $props();

	const MAX = 3;
	const days = $derived(eachDay(from, to));
	const heads = $derived(days.slice(0, 7).map((d) => WEEKDAYS_SHORT[weekdayOf(d)]));
</script>

<div class="overflow-hidden rounded-xl border bg-card shadow-xs">
	<div class="grid grid-cols-7 border-b bg-muted/60 text-center text-xs font-medium text-muted-foreground">
		{#each heads as h (h)}<div class="py-2">{h}</div>{/each}
	</div>
	<div class="grid grid-cols-7">
		{#each days as day, i (day)}
			{@const list = entries.filter((e) => e.day === day)}
			{@const away = blocks.filter((b) => b.day === day)}
			{@const awayNames = [...new Set(away.map((b) => b.personName))]}
			<div class={cn('group min-h-24 border-b p-1 sm:min-h-28', i % 7 !== 0 && 'border-l', day.slice(0, 7) !== month && 'bg-muted/30 text-muted-foreground')}>
				<div class="flex items-center justify-between">
					<a
						href="?view=day&date={day}"
						class={cn('inline-flex size-6 items-center justify-center rounded-full text-xs hover:bg-muted', day === today && 'bg-primary font-semibold text-primary-foreground hover:bg-primary')}
						>{Number(day.slice(8, 10))}</a
					>
					{#if manager}
						<button type="button" class="hidden rounded px-1 text-xs text-muted-foreground group-hover:inline hover:bg-muted hover:text-foreground" onclick={() => onadd(day)} aria-label="Add on {day}">+ Add</button>
					{/if}
				</div>
				<div class="mt-0.5 flex flex-col gap-0.5">
					{#each list.slice(0, MAX) as e (e.id)}
						{@const clash = clashText(e)}
						<button
							type="button"
							onclick={() => onentry(e)}
							class={cn('flex items-center gap-1 truncate rounded px-1 py-0.5 text-left text-[11px] leading-tight', e.mine ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-foreground hover:bg-primary/20')}
							title="{e.dutyName}: {e.personName}, {e.start} to {e.end}{clash ? `\n${clash}` : ''}"
						>
							{#if clash}<TriangleAlert class="size-3 shrink-0 text-amber-500" />{/if}
							<span class="truncate"><span class="max-sm:hidden">{e.start} </span>{e.dutyName} · {firstName(e.personName)}</span>
						</button>
					{/each}
					{#if list.length > MAX}
						<a href="?view=day&date={day}" class="px-1 text-[11px] text-muted-foreground hover:underline">{list.length - MAX} more</a>
					{/if}
					{#if awayNames.length}
						<span class="unavailable truncate rounded px-1 py-0.5 text-[11px] text-muted-foreground" title="Unavailable: {awayNames.join(', ')}">
							{awayNames.length === 1 ? `${firstName(awayNames[0])} unavailable` : `${awayNames.length} unavailable`}
						</span>
					{/if}
				</div>
			</div>
		{/each}
	</div>
</div>
