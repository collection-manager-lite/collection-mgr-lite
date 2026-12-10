<script lang="ts">
	import { PageHeader } from '#lib/components/help/index.ts';
	import UserFieldForm from '#lib/components/user-fields/user-field-form.svelte';

	let { data } = $props();
</script>

<PageHeader title="Edit {data.field.name}" description="Changes show on records straight away, and on the website when it is next published." helpTopic="settings-user-fields" />
{#key data.field.code}
	<UserFieldForm field={data.field} usage={data.usage} submitLabel="Save field" />
{/key}
