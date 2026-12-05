<script lang="ts">
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { getHelp, renderHelp } from '#lib/help.ts';
	import Code from '@lucide/svelte/icons/code';
	import Scale from '@lucide/svelte/icons/scale';

	let { data } = $props();
	const topic = getHelp('about')!;
</script>

<PageHeader title="About Collection Manager Lite" description="Version, copyright, licence and source code." helpTopic="about" />

<div class="grid max-w-3xl gap-4">
	<section class="grid gap-3 rounded-xl border bg-card p-6 shadow-xs">
		<dl class="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
			<dt class="text-muted-foreground">Version</dt>
			<dd class="font-mono">{data.version}</dd>
			<dt class="text-muted-foreground">Copyright</dt>
			<dd>© 2026 The Collection Mgr - Lite Team</dd>
			<dt class="text-muted-foreground">Licence</dt>
			<dd>GNU Affero General Public License v3.0 only (AGPL-3.0-only)</dd>
			<dt class="text-muted-foreground">Source code</dt>
			<dd><a class="break-all text-primary underline" href={data.sourceCodeUrl} rel="noopener" target="_blank">{data.sourceCodeUrl}</a></dd>
		</dl>
		<div class="flex flex-wrap gap-2 pt-1">
			<Button href={data.sourceCodeUrl} target="_blank" rel="noopener"><Code /> Get the source code</Button>
			<Button variant="outline" href="https://www.gnu.org/licenses/agpl-3.0.html" target="_blank" rel="noopener"><Scale /> Read the full licence</Button>
		</div>
	</section>
	<article class="prose-help rounded-xl border bg-card p-6 shadow-xs">
		{@html renderHelp(topic)}
	</article>
</div>
