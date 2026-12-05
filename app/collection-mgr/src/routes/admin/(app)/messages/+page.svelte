<script lang="ts">
	import { PageHeader } from '#lib/components/help/index.ts';
	import UserAvatar from '#lib/components/user-avatar.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { formatDateTime } from '#lib/format.ts';
	import { cn } from '#lib/utils.ts';
	import Plus from '@lucide/svelte/icons/plus';

	let { data } = $props();
	const person = (t: (typeof data.threads)[number]) => {
		const [firstName, ...rest] = t.personName.split(' ');
		return { id: t.ownerId, firstName, lastName: rest.join(' '), image: t.image };
	};
</script>

<PageHeader
	title="Messages"
	description={data.manager
		? 'The roster managers’ inbox: every message about the roster, from everyone. Any roster manager can reply.'
		: 'Write to the roster managers about your duties, a swap, or being away. Only you and the roster managers see these messages.'}
	helpTopic="roster-messages"
>
	{#snippet actions()}
		<Button href="/admin/messages/new"><Plus /> New message</Button>
	{/snippet}
</PageHeader>

{#if data.threads.length}
	<ul class="divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
		{#each data.threads as t (t.id)}
			<li>
				<a href="/admin/messages/{t.id}" class={cn('flex items-center gap-3 px-4 py-3 hover:bg-muted/50', t.unread && 'bg-primary/5')}>
					<UserAvatar user={person(t)} class="size-9 text-xs" />
					<span class="min-w-0 flex-1">
						<span class={cn('block truncate text-sm', t.unread ? 'font-semibold' : 'font-medium')}>{t.subject}</span>
						<span class="block truncate text-xs text-muted-foreground">
							{data.manager ? `${t.personName} · ` : ''}{t.count} {t.count === 1 ? 'message' : 'messages'} · last {formatDateTime(t.lastAt, data.dates.format, data.timeZone)}
						</span>
					</span>
					{#if t.unread}<span class="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{t.unread} new</span>{/if}
				</a>
			</li>
		{/each}
	</ul>
{:else}
	<div class="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground shadow-xs">
		{data.manager ? 'No roster messages yet. When someone writes to the roster managers, it shows here.' : 'No messages yet. Press New message to ask about a duty, a swap or time away.'}
	</div>
{/if}
