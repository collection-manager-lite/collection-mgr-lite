<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Sheet from '#lib/components/ui/sheet/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import ProfileFields from '#lib/components/profile-fields.svelte';
	import UserAvatar from '#lib/components/user-avatar.svelte';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import { formatDateTime } from '#lib/format.ts';
	import { withToast } from '#lib/forms.ts';
	import Info from '@lucide/svelte/icons/info';
	import { roleLabel } from '#lib/roster.ts';

	let { data } = $props();
	type U = (typeof data.users)[number];

	let q = $state('');
	let filter = $state<'active' | 'inactive' | 'all'>('active');
	let addForm = $state<HTMLFormElement | null>(null);
	let editOpen = $state(false);
	let editing = $state<U | null>(null);
	let editActive = $state(true);
	let editRole = $state('user');
	let editRoster = $state(false);
	let addRole = $state('user');

	const shown = $derived(
		data.users.filter(
			(u) =>
				(filter === 'all' || (filter === 'active' ? u.active : !u.active)) &&
				`${u.firstName} ${u.lastName} ${u.email} ${u.jobRole ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())
		)
	);
	const hiddenInactive = $derived(filter === 'active' ? data.users.filter((u) => !u.active).length : 0);
	const isMe = (u: U) => u.id === data.user.id;
	const columns: DataColumn<U>[] = [
		{ id: 'name', header: 'Name', value: (u) => `${u.firstName} ${u.lastName}`, filter: 'text', hideable: false },
		{ id: 'jobRole', header: 'Job role', value: (u) => u.jobRole ?? '', filter: 'text', class: 'hidden 2xl:table-cell' },
		{ id: 'email', header: 'Email', value: (u) => u.email, filter: 'text', class: 'hidden md:table-cell' },
		{ id: 'role', header: 'Role', value: (u) => u.role, filter: 'select', options: [{ value: 'admin', label: 'Admin' }, { value: 'user', label: 'User' }, { value: 'staff', label: 'Staff' }] },
		{
			id: 'status',
			header: 'Status',
			value: (u) => status(u).label,
			filter: 'select',
			options: ['Active', 'Invited', 'Inactive'].map((v) => ({ value: v, label: v }))
		},
		{ id: 'lastSignIn', header: 'Last signed in', value: (u) => (u.lastSignInAt ? new Date(u.lastSignInAt) : null), filter: 'date', class: 'hidden lg:table-cell' },
		{ id: 'actions', header: 'Actions', srOnly: true, cellClass: 'text-right whitespace-nowrap' }
	];

	function edit(u: U) {
		editing = { ...u };
		editActive = u.active;
		editRole = u.role;
		editRoster = u.canManageRoster;
		editOpen = true;
	}
	function status(u: U) {
		if (!u.active) return { label: 'Inactive', variant: 'secondary' as const };
		if (!u.lastSignInAt) return { label: 'Invited', variant: 'warning' as const };
		return { label: 'Active', variant: 'success' as const };
	}
</script>

{#snippet cell({ row: u, id }: { row: U; id: string })}
	{#if id === 'name'}
		<span class="flex items-center gap-2.5">
			<UserAvatar user={u} class="size-8 text-xs" />
			<span class="min-w-0">
				{u.firstName} {u.lastName}
				{#if isMe(u)}<span class="text-muted-foreground">(you)</span>{/if}
				{#if u.jobRole}<span class="block text-xs text-muted-foreground 2xl:hidden">{u.jobRole}</span>{/if}
				<span class="block text-xs text-muted-foreground md:hidden">{u.email}</span>
			</span>
		</span>
	{:else if id === 'jobRole'}{u.jobRole ?? ''}
	{:else if id === 'email'}{u.email}
	{:else if id === 'role'}<span class="inline-flex flex-wrap gap-1"><Badge variant={u.role === 'admin' ? 'default' : 'secondary'}>{roleLabel(u.role)}</Badge>{#if u.canManageRoster && u.role !== 'admin'}<Badge variant="outline">Manages roster</Badge>{/if}</span>
	{:else if id === 'status'}{@const s = status(u)}<Badge variant={s.variant}>{s.label}</Badge>
	{:else if id === 'lastSignIn'}{u.lastSignInAt ? formatDateTime(u.lastSignInAt, data.dateFormat, data.timeZone) : 'Not yet'}
	{:else if id === 'actions'}
		{#if u.active && !u.lastSignInAt}
			<form method="POST" action="?/resend" use:enhance={withToast()} class="inline">
				<input type="hidden" name="id" value={u.id} />
				<Button type="submit" variant="outline" size="sm">Resend invite</Button>
			</form>
		{/if}
		<Button variant="outline" size="sm" onclick={() => edit(u)}>Edit</Button>
	{/if}
{/snippet}

<PageHeader
	title="Users"
	description="People who can sign in. New users get an email invitation and sign in with a one time code; there are no passwords."
	helpTopic="settings-users"
/>

<div class="rounded-xl border bg-card p-5 shadow-xs">
	<div class="flex flex-col gap-2 sm:flex-row">
		<Input bind:value={q} placeholder="Search by name, email or job role" aria-label="Search users" />
		<NativeSelect bind:value={filter} class="w-full sm:w-44" aria-label="Show">
			<option value="active">Active users</option>
			<option value="inactive">Inactive users</option>
			<option value="all">All users</option>
		</NativeSelect>
	</div>

	<div class="mt-4 overflow-x-auto rounded-lg border">
		<DataTable id="users" {columns} rows={shown} rowKey={(u) => u.id} {cell} noun="users" />
	</div>
	<p class="mt-3 text-sm text-muted-foreground">
		Showing {shown.length} {shown.length === 1 ? 'user' : 'users'}.
		{#if hiddenInactive}{hiddenInactive} inactive {hiddenInactive === 1 ? 'user is' : 'users are'} hidden; their names stay on everything they recorded.{/if}
	</p>
</div>

<form
	bind:this={addForm}
	method="POST"
	action="?/add"
	use:enhance={withToast({ onSuccess: () => { addForm?.reset(); addRole = 'user'; } })}
	class="mt-6 grid gap-4 rounded-xl border bg-card p-5 shadow-xs"
>
	<h2 class="text-lg font-semibold">Add a user</h2>
	<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
		<div class="grid gap-2"><Label for="firstName">First name</Label><Input id="firstName" name="firstName" required placeholder="For example Robin" /></div>
		<div class="grid gap-2"><Label for="lastName">Last name</Label><Input id="lastName" name="lastName" required placeholder="For example Lee" /></div>
		<div class="grid gap-2"><Label for="email">Email</Label><Input id="email" name="email" type="email" required placeholder="name@example.org" /></div>
		<div class="grid gap-2">
			<Label for="role">Role</Label>
			<NativeSelect class="w-full" id="role" name="role" bind:value={addRole}><option value="user">User</option><option value="staff">Staff</option><option value="admin">Admin</option></NativeSelect>
		</div>
	</div>
	{#if addRole !== 'admin' && data.rosterOn}
		<label class="flex items-start gap-3 text-sm">
			<Switch name="canManageRoster" class="mt-0.5" />
			<span><span class="font-medium">Manage Roster</span><br /><span class="text-muted-foreground">Can add, change and cancel roster entries, and read and answer every roster message. Admins always can.</span></span>
		</label>
	{/if}
	<div class="flex items-start gap-2 rounded-lg bg-muted p-3 text-sm">
		<Info class="mt-0.5 size-4 shrink-0" />
		<p>
			<strong>Users</strong> manage all objects, media, locations, valuations and CSV import. <strong>Admins</strong> can also change
			settings and manage users. <strong>Staff</strong>, such as volunteers on the roster, see only the roster, roster messages, their
			profile and help. You cannot deactivate yourself or remove your own Admin role, and the last active Admin cannot be deactivated.
		</p>
	</div>
	<div class="flex justify-end"><Button type="submit">Send invitation</Button></div>
</form>

<Sheet.Root bind:open={editOpen}>
	<Sheet.Content class="overflow-y-auto p-6">
		{#if editing}
			<Sheet.Title class="text-lg font-semibold">Edit {editing.firstName} {editing.lastName}</Sheet.Title>
			<form method="POST" action="?/update" enctype="multipart/form-data" use:enhance={withToast({ onSuccess: () => (editOpen = false) })} class="grid gap-4">
				<input type="hidden" name="id" value={editing.id} />
				<div class="grid gap-2"><Label for="e-first">First name</Label><Input id="e-first" name="firstName" value={editing.firstName} required /></div>
				<div class="grid gap-2"><Label for="e-last">Last name</Label><Input id="e-last" name="lastName" value={editing.lastName} required /></div>
				<div class="grid gap-2">
					<Label>Email</Label>
					<p class="text-sm">{editing.email}</p>
					<p class="text-xs text-muted-foreground">To change an email address, add the new address as a user and deactivate this one.</p>
				</div>
				<div class="grid gap-2">
					<Label for="e-role">Role</Label>
					<NativeSelect class="w-full" id="e-role" name="role" bind:value={editRole} disabled={isMe(editing) && editing.role === 'admin'}>
						<option value="user">User</option><option value="staff">Staff</option><option value="admin">Admin</option>
					</NativeSelect>
					{#if isMe(editing) && editing.role === 'admin'}
						<input type="hidden" name="role" value="admin" />
						<p class="text-xs text-muted-foreground">You cannot remove your own Admin role.</p>
					{/if}
				</div>
				{#if editRole !== 'admin' && !data.rosterOn}
					<!-- The roster is switched off: keep the person's Manage Roster tick as it is. -->
					{#if editRoster}<input type="hidden" name="canManageRoster" value="on" />{/if}
				{:else if editRole !== 'admin'}
					<label class="flex items-start gap-3 text-sm">
						<Switch name="canManageRoster" bind:checked={editRoster} class="mt-0.5" />
						<span><span class="font-medium">Manage Roster</span><br /><span class="text-muted-foreground">Can add, change and cancel roster entries, and read and answer every roster message.</span></span>
					</label>
				{:else}
					<p class="text-xs text-muted-foreground">Admins always manage the roster.</p>
				{/if}
				<ProfileFields profile={editing} idPrefix="e" maxUploadMb={data.maxUploadMb} />
				<label class="flex items-start gap-3 text-sm">
					<Switch name="active" bind:checked={editActive} disabled={isMe(editing)} class="mt-0.5" />
					<span><span class="font-medium">Active</span><br /><span class="text-muted-foreground"
							>{isMe(editing) ? 'You cannot deactivate your own account.' : 'Inactive users cannot sign in. Their name stays on their records.'}</span
						></span>
				</label>
				{#if isMe(editing)}<input type="hidden" name="active" value="on" />{/if}
				<div class="flex justify-end gap-2 border-t pt-4">
					<Button variant="outline" onclick={() => (editOpen = false)}>Cancel</Button>
					<Button type="submit">Save user</Button>
				</div>
			</form>
		{/if}
	</Sheet.Content>
</Sheet.Root>
