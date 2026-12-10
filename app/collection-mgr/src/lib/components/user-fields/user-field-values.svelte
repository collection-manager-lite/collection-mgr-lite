<script lang="ts">
	/**
	 * The user field values of one section on a record page, as definition list
	 * entries (dt/dd) to sit inside the card's <dl>. Links open in a new tab and
	 * only http and https links are made clickable. With hideEmpty, fields
	 * without a value are left out (used on compact lists such as stories).
	 */
	import { formatDay, type DateFormat } from '#lib/format.ts';
	import { displayUserFieldValue, safeLink, type UserFieldDef, type UserFieldValues } from '#lib/user-fields.ts';
	import Lock from '@lucide/svelte/icons/lock';

	let {
		fields,
		values,
		dateFormat,
		hideEmpty = false
	}: { fields: UserFieldDef[]; values: UserFieldValues | null | undefined; dateFormat: DateFormat; hideEmpty?: boolean } = $props();
	const shown = $derived(hideEmpty ? fields.filter((f) => displayUserFieldValue(f, values?.[f.code], (d) => d) !== '') : fields);
</script>

{#each shown as f (f.code)}
	{@const text = displayUserFieldValue(f, values?.[f.code], (d) => formatDay(d, dateFormat))}
	<div class={f.dataType === 'longtext' ? 'sm:col-span-2' : ''}>
		<dt class="flex items-center gap-1 text-xs font-medium text-muted-foreground">
			{f.name}
			{#if f.restricted}<Lock class="size-3" aria-label="Admins only" />{/if}
		</dt>
		<dd class="mt-0.5 text-sm break-words whitespace-pre-line {text ? '' : 'text-muted-foreground'}">
			{#if text && f.dataType === 'link' && safeLink(text)}
				<a href={text} target="_blank" rel="noopener noreferrer" class="underline underline-offset-2">{text}</a>
			{:else}
				{text || 'Not recorded'}
			{/if}
		</dd>
	</div>
{/each}
