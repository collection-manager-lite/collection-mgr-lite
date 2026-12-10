<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { USER_FIELD_RECORDS, USER_FIELD_RECORD_LABELS, USER_FIELD_SECTIONS, USER_FIELD_TYPE_INFO, fieldsInSection } from '#lib/user-fields.ts';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import Lock from '@lucide/svelte/icons/lock';
	import Plus from '@lucide/svelte/icons/plus';

	let { data } = $props();
	const quiet = withToast();
	const active = $derived(data.fields.filter((f) => f.active));
	const retired = $derived(data.fields.filter((f) => !f.active));
</script>

<PageHeader title="User fields" description="Extra fields for things the standard record does not cover. Add as many as you need." helpTopic="settings-user-fields">
	{#snippet actions()}<Button href="/admin/settings/user-fields/new"><Plus /> Add field</Button>{/snippet}
</PageHeader>

{#if !data.fields.length}
	<div class="rounded-xl border bg-card shadow-xs">
		<EmptyState title="No user fields yet">
			Add a field for anything your collection records that the standard record does not, such as a former owner, a donor reference or the date an object was last exhibited. You choose its name, type, where it shows and who can see it.
			{#snippet actions()}<Button href="/admin/settings/user-fields/new"><Plus /> Add field</Button>{/snippet}
		</EmptyState>
	</div>
{:else}
	<div class="grid gap-6">
		{#each USER_FIELD_RECORDS as rec (rec)}
			<section class="grid gap-3 rounded-xl border bg-card p-5 shadow-xs">
				<h2 class="text-lg font-semibold">{USER_FIELD_RECORD_LABELS[rec]}</h2>
				{#each USER_FIELD_SECTIONS[rec] as sec (sec.id)}
					{@const list = fieldsInSection(active, rec, sec.id)}
					{#if list.length}
						<div>
							<h3 class="mb-1.5 text-sm font-medium text-muted-foreground">{sec.label}</h3>
							<ul class="divide-y rounded-lg border">
								{#each list as f, i (f.code)}
									<li class="flex flex-wrap items-center gap-2 px-3 py-2">
										<form method="POST" action="?/move" use:enhance={quiet} class="flex">
											<input type="hidden" name="code" value={f.code} />
											<Button type="submit" name="direction" value="up" variant="ghost" size="icon" disabled={i === 0} aria-label="Move {f.name} up"><ChevronUp /></Button>
											<Button type="submit" name="direction" value="down" variant="ghost" size="icon" disabled={i === list.length - 1} aria-label="Move {f.name} down"><ChevronDown /></Button>
										</form>
										<div class="min-w-48 flex-1">
											<a href="/admin/settings/user-fields/{f.code}" class="font-medium hover:underline">{f.name}</a>
											<span class="ml-1 font-mono text-xs text-muted-foreground">{f.code}</span>
											<div class="mt-1 flex flex-wrap gap-1">
												<Badge variant="secondary">{USER_FIELD_TYPE_INFO[f.dataType].label}</Badge>
												{#if f.required}<Badge variant="outline">Required</Badge>{/if}
												{#if f.restricted}<Badge variant="outline"><Lock class="size-3" /> Admins only</Badge>{/if}
												{#if f.showOnWebsite}<Badge variant="outline">Website</Badge>{/if}
												{#if f.showInApi}<Badge variant="outline">Open API</Badge>{/if}
												<span class="text-xs text-muted-foreground">{f.usage} {f.usage === 1 ? 'record' : 'records'} filled in</span>
											</div>
										</div>
										<Button variant="outline" size="sm" href="/admin/settings/user-fields/{f.code}">Edit</Button>
										<form method="POST" action="?/retire" use:enhance={quiet}>
											<input type="hidden" name="code" value={f.code} />
											<Button type="submit" variant="ghost" size="sm">Retire</Button>
										</form>
									</li>
								{/each}
							</ul>
						</div>
					{/if}
				{/each}
				{#if !active.some((f) => f.recordType === rec)}
					<p class="text-sm text-muted-foreground">No fields on {USER_FIELD_RECORD_LABELS[rec].toLowerCase()} yet.</p>
				{/if}
			</section>
		{/each}

		{#if retired.length}
			<section class="grid gap-2 rounded-xl border bg-card p-5 shadow-xs">
				<h2 class="font-semibold">Retired</h2>
				<p class="text-sm text-muted-foreground">Retired fields are hidden from records, forms, the website and the API. Their values are kept and come back when you restore the field.</p>
				<ul class="flex flex-wrap gap-2">
					{#each retired as f (f.code)}
						<li>
							<form method="POST" action="?/restore" use:enhance={quiet} class="flex items-center gap-1">
								<input type="hidden" name="code" value={f.code} />
								<Badge variant="outline">{f.name} ({USER_FIELD_RECORD_LABELS[f.recordType].toLowerCase()}, {f.code})</Badge>
								<Button type="submit" variant="ghost" size="sm">Restore</Button>
							</form>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
{/if}
