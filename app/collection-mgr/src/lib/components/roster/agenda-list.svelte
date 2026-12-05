<script lang="ts">
	import UserAvatar from '#lib/components/user-avatar.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { longDay } from '#lib/roster.ts';
	import { cn } from '#lib/utils.ts';
	import { clashText, type RosterBlock, type RosterEntry } from './types';

	/** Agenda view: the days that have duties, as a list (from Rosty's agenda view). */
	let { entries, blocks, today, onentry }: { entries: RosterEntry[]; blocks: RosterBlock[]; today: string; onentry: (e: RosterEntry) => void } = $props();

	const days = $derived([...new Set([...entries.map((e) => e.day), ...blocks.map((b) => b.day)])].sort());
	const person = (e: RosterEntry) => {
		const [firstName, ...rest] = e.personName.split(' ');
		return { id: e.userId, firstName, lastName: rest.join(' '), image: e.image };
	};
</script>

{#if !days.length}
	<div class="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground shadow-xs">Nothing on the roster for these four weeks.</div>
{:else}
	<div class="grid min-w-0 gap-5">
		{#each days as day (day)}
			{@const list = entries.filter((e) => e.day === day)}
			{@const away = blocks.filter((b) => b.day === day)}
			<section>
				<h2 class={cn('mb-2 border-b pb-1 text-sm font-semibold', day === today ? 'text-primary' : 'text-muted-foreground')}>
					{longDay(day)}{day === today ? ' (today)' : ''}
				</h2>
				<div class="grid gap-2">
					{#each list as e (e.id)}
						{@const clash = clashText(e)}
						<button
							type="button"
							onclick={() => onentry(e)}
							class={cn('flex w-full min-w-0 items-center gap-3 rounded-lg border bg-card px-3 py-2 text-left shadow-xs hover:bg-muted/50', e.mine && 'border-l-4 border-l-primary')}
						>
							<span class="w-14 shrink-0 text-sm text-muted-foreground tabular-nums sm:w-28">{e.start} to {e.end}</span>
							<UserAvatar user={person(e)} class="size-8 text-xs max-sm:hidden" />
							<span class="min-w-0 flex-1">
								<span class="block truncate text-sm font-medium">{e.dutyName}</span>
								<span class="block truncate text-sm">{e.personName}{e.mine ? ' (you)' : ''}</span>
								{#if e.note}<span class="block truncate text-xs text-muted-foreground">{e.note}</span>{/if}
							</span>
							{#if clash}<Badge variant="warning">{clash}</Badge>{/if}
						</button>
					{/each}
					{#each away as b (b.id + b.start)}
						<div class="unavailable rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
							{b.personName} unavailable{b.allDay ? ' all day' : `, ${b.start} to ${b.end === '24:00' ? 'midnight' : b.end}`}{b.reason ? ` (${b.reason})` : ''}
						</div>
					{/each}
				</div>
			</section>
		{/each}
	</div>
{/if}
