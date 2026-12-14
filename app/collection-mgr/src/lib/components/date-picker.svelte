<script lang="ts" module>
	import type { DateFormat } from '#lib/format.ts';

	/** The Regional settings a date picker needs. The (app) layout supplies them as data.dates. */
	export interface DatePickerSettings {
		format: DateFormat;
		weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6;
		timeZone: string;
		locale: string;
	}
</script>

<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Calendar } from '#lib/components/ui/calendar/index.ts';
	import * as Popover from '#lib/components/ui/popover/index.ts';
	import { formatDay, todayIn } from '#lib/format.ts';
	import { cn } from '#lib/utils.ts';
	import { parseDate, type DateValue } from '@internationalized/date';
	import CalendarIcon from '@lucide/svelte/icons/calendar';
	import X from '@lucide/svelte/icons/x';

	/**
	 * A shadcn-svelte date picker (Popover and Calendar) that shows dates in the
	 * Admin's date format. The form receives an ISO date (YYYY-MM-DD) under
	 * `name`, so the server code is the same whatever the display format.
	 */
	let {
		id,
		name,
		value = $bindable(''),
		format,
		weekStartsOn,
		timeZone,
		locale,
		min,
		max,
		required = false,
		disabled = false,
		placeholder = 'Choose a date',
		fromYear = 1800,
		class: className,
		onchange
	}: DatePickerSettings & {
		id?: string;
		name?: string;
		value?: string | null;
		/** Earliest and latest dates allowed, ISO (YYYY-MM-DD). */
		min?: string;
		max?: string;
		required?: boolean;
		disabled?: boolean;
		placeholder?: string;
		fromYear?: number;
		class?: string;
		onchange?: (value: string) => void;
	} = $props();

	let open = $state(false);

	function toDate(v: string | null | undefined): DateValue | undefined {
		if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v.slice(0, 10))) return undefined;
		try {
			return parseDate(v.slice(0, 10));
		} catch {
			return undefined;
		}
	}

	const selected = $derived(toDate(value));
	const minValue = $derived(toDate(min));
	const maxValue = $derived(toDate(max));
	const today = $derived(todayIn(timeZone));
	const thisYear = $derived(Number(today.slice(0, 4)));
	const years = $derived.by(() => {
		const from = minValue?.year ?? fromYear;
		const to = maxValue?.year ?? thisYear + 10;
		return Array.from({ length: Math.max(1, to - from + 1) }, (_, i) => from + i);
	});
	// The month the calendar opens on: the chosen date, else today (in the Admin time zone), kept inside min and max.
	let shownMonth = $state<DateValue | undefined>(undefined);
	$effect(() => {
		if (!open) return;
		let start = selected ?? toDate(today);
		if (start && maxValue && start.compare(maxValue) > 0) start = maxValue;
		if (start && minValue && start.compare(minValue) < 0) start = minValue;
		shownMonth = start;
	});

	function choose(d: DateValue | undefined) {
		value = d ? d.toString() : '';
		open = false;
		onchange?.(value ?? '');
	}
	function clear() {
		value = '';
		onchange?.('');
	}
</script>

<div class={cn('relative flex w-full min-w-0', className)}>
	<Popover.Root bind:open>
		<Popover.Trigger {id} {disabled}>
			{#snippet child({ props })}
				<Button
					{...props}
					variant="outline"
					class={cn('w-full justify-start px-2.5 text-left font-normal', !selected && 'text-muted-foreground', selected && !required && 'pr-8')}
					aria-label={selected ? `Date: ${formatDay(value, format)}. Change` : placeholder}
				>
					<CalendarIcon class="text-muted-foreground" />
					<span class="truncate">{selected ? formatDay(value, format) : placeholder}</span>
				</Button>
			{/snippet}
		</Popover.Trigger>
		<Popover.Content class="w-auto overflow-hidden p-0" align="start">
			<Calendar
				type="single"
				value={selected}
				bind:placeholder={shownMonth}
				onValueChange={(d) => choose(d)}
				{weekStartsOn}
				{locale}
				{minValue}
				{maxValue}
				{years}
				captionLayout="dropdown"
				calendarLabel="Choose a date"
			/>
		</Popover.Content>
	</Popover.Root>
	{#if selected && !required && !disabled}
		<button type="button" class="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Clear the date" onclick={clear}>
			<X class="size-3.5" />
		</button>
	{/if}
	{#if name}
		<input type="hidden" {name} value={value ?? ''} />
	{/if}
	{#if required && name}
		<!-- Lets the browser stop the form when a required date is empty. defaultValue keeps it filled after
		     form.reset(), which forms that stay open for the next entry (such as Add a valuation) call. -->
		<input tabindex="-1" aria-hidden="true" class="pointer-events-none absolute inset-0 opacity-0" value={value ?? ''} defaultValue={value ?? ''} required />
	{/if}
</div>
