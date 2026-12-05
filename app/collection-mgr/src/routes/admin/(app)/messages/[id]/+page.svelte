<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import UserAvatar from '#lib/components/user-avatar.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { formatDateTime } from '#lib/format.ts';
	import { withToast } from '#lib/forms.ts';
	import { cn } from '#lib/utils.ts';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';

	let { data } = $props();
	let body = $state('');
	const person = (m: (typeof data.thread.messages)[number]) => {
		const [firstName, ...rest] = m.senderName.split(' ');
		return { id: m.senderId, firstName, lastName: rest.join(' '), image: m.image };
	};
</script>

<PageHeader
	title={data.thread.subject}
	tabTitle="Messages"
	description={data.manager ? `Conversation with ${data.thread.ownerName}. Every roster manager can read and reply.` : 'Between you and the roster managers.'}
	helpTopic="roster-messages"
>
	{#snippet actions()}
		<Button variant="outline" href="/admin/messages"><ArrowLeft /> All messages</Button>
	{/snippet}
</PageHeader>

<div class="grid max-w-3xl gap-3">
	{#each data.thread.messages as m (m.id)}
		<div class={cn('flex gap-3', m.mine && 'flex-row-reverse')}>
			<UserAvatar user={person(m)} class="size-8 text-xs" />
			<div class={cn('max-w-[85%] rounded-xl border px-4 py-2.5 shadow-xs', m.mine ? 'bg-primary/10' : 'bg-card')}>
				<p class="text-xs text-muted-foreground">
					{m.mine ? 'You' : m.senderName}{m.fromManager && !m.mine ? ' (roster manager)' : ''} · {formatDateTime(m.createdAt, data.dates.format, data.timeZone)}
				</p>
				{#if m.body === null}
					<p class="mt-1 text-sm text-muted-foreground italic">Message withdrawn.</p>
				{:else}
					<p class="mt-1 text-sm whitespace-pre-wrap">{m.body}</p>
					{#if m.mine}
						<form method="POST" action="?/withdraw" use:enhance={withToast()} class="mt-1">
							<input type="hidden" name="id" value={m.id} />
							<button type="submit" class="text-xs text-muted-foreground hover:text-foreground hover:underline">Withdraw</button>
						</form>
					{/if}
				{/if}
			</div>
		</div>
	{/each}

	<form method="POST" action="?/reply" use:enhance={withToast({ onSuccess: () => (body = '') })} class="mt-2 grid gap-2 rounded-xl border bg-card p-4 shadow-xs">
		<label for="reply" class="text-sm font-medium">Reply</label>
		<Textarea id="reply" name="body" bind:value={body} rows={3} maxlength={4000} required />
		<div class="flex justify-end"><Button type="submit" disabled={!body.trim()}>Send reply</Button></div>
	</form>
</div>
