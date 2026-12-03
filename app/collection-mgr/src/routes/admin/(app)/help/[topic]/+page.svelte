<script lang="ts">
	import { PageHeader } from '#lib/components/help/index.ts';
	import { getHelp, renderHelp } from '#lib/help.ts';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';

	let { data } = $props();
	const topic = $derived(getHelp(data.topicId)!);
</script>

<a href="/admin/help" class="mb-4 inline-flex items-center gap-1 text-sm text-primary hover:underline"><ArrowLeft class="size-4" /> All help topics</a>
<!-- This page shows any topic; its own "?" explains the Help Centre. -->
<PageHeader title={topic.title} description={topic.spectrum ? `Spectrum procedure: ${topic.spectrum}` : topic.summary} helpTopic="help-centre" />
<article class="prose-help max-w-3xl rounded-xl border bg-card p-6 shadow-xs">
	{@html renderHelp(topic)}
</article>
