<script lang="ts">
	import { PageHeader } from '#lib/components/help/index.ts';
	import UserFieldForm from '#lib/components/user-fields/user-field-form.svelte';
</script>

<PageHeader title="Add a user field" description="Name it, choose its data type and where it shows, then decide who can see it." helpTopic="settings-user-fields" />
<UserFieldForm submitLabel="Add field" />
