<script lang="ts">
	/**
	 * Simple rich text editor for stories (Tiptap). Offers only what Markdown
	 * can hold: headings, bold, italics, lists, links and quotes. The text is
	 * kept as Markdown in a hidden form field named by `name`.
	 */
	import { onDestroy, onMount } from 'svelte';
	import { Editor } from '@tiptap/core';
	import StarterKit from '@tiptap/starter-kit';
	import { Markdown } from '@tiptap/markdown';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import Bold from '@lucide/svelte/icons/bold';
	import Heading2 from '@lucide/svelte/icons/heading-2';
	import Heading3 from '@lucide/svelte/icons/heading-3';
	import Italic from '@lucide/svelte/icons/italic';
	import Link2 from '@lucide/svelte/icons/link-2';
	import List from '@lucide/svelte/icons/list';
	import ListOrdered from '@lucide/svelte/icons/list-ordered';
	import Quote from '@lucide/svelte/icons/quote';
	import Redo from '@lucide/svelte/icons/redo-2';
	import Undo from '@lucide/svelte/icons/undo-2';

	let { value = $bindable(''), name = 'body', id = 'story-body', labelledby }: { value?: string; name?: string; id?: string; labelledby?: string } = $props();

	let element = $state<HTMLDivElement | null>(null);
	let editor = $state<Editor | null>(null);
	let tick = $state(0);
	let linkOpen = $state(false);
	let linkUrl = $state('');

	onMount(() => {
		editor = new Editor({
			element: element!,
			extensions: [
				StarterKit.configure({
					heading: { levels: [2, 3] },
					code: false,
					codeBlock: false,
					strike: false,
					underline: false,
					link: { openOnClick: false, autolink: true, protocols: ['http', 'https', 'mailto'], defaultProtocol: 'https' }
				}),
				Markdown
			],
			content: value,
			contentType: 'markdown',
			editorProps: {
				attributes: {
					id,
					class: 'story-prose min-h-64 px-4 py-3 outline-none',
					role: 'textbox',
					'aria-multiline': 'true',
					...(labelledby ? { 'aria-labelledby': labelledby } : {})
				}
			},
			onTransaction: () => (tick += 1),
			onUpdate: ({ editor: e }) => (value = e.getMarkdown())
		});
	});
	onDestroy(() => editor?.destroy());

	const active = (n: string, attrs?: Record<string, unknown>) => {
		void tick; // re-check after every change
		return editor?.isActive(n, attrs) ?? false;
	};

	function openLink() {
		linkUrl = (editor?.getAttributes('link').href as string | undefined) ?? '';
		linkOpen = true;
	}
	function applyLink() {
		const url = linkUrl.trim();
		const chain = editor?.chain().focus().extendMarkRange('link');
		if (!url) chain?.unsetLink().run();
		else chain?.setLink({ href: /^(https?:|mailto:)/i.test(url) ? url : `https://${url}` }).run();
		linkOpen = false;
	}
</script>

<div class="rounded-md border bg-background shadow-xs focus-within:ring-[3px] focus-within:ring-ring/50">
	<div class="flex flex-wrap items-center gap-0.5 border-b p-1" role="toolbar" aria-label="Formatting">
		{#snippet tool(label: string, on: boolean, run: () => void, Icon: typeof Bold)}
			<Button type="button" variant={on ? 'secondary' : 'ghost'} size="icon" class="size-8" aria-label={label} title={label} aria-pressed={on} onmousedown={(e: MouseEvent) => e.preventDefault()} onclick={run} disabled={!editor}>
				<Icon />
			</Button>
		{/snippet}
		{@render tool('Heading', active('heading', { level: 2 }), () => editor?.chain().focus().toggleHeading({ level: 2 }).run(), Heading2)}
		{@render tool('Subheading', active('heading', { level: 3 }), () => editor?.chain().focus().toggleHeading({ level: 3 }).run(), Heading3)}
		{@render tool('Bold', active('bold'), () => editor?.chain().focus().toggleBold().run(), Bold)}
		{@render tool('Italic', active('italic'), () => editor?.chain().focus().toggleItalic().run(), Italic)}
		{@render tool('Bulleted list', active('bulletList'), () => editor?.chain().focus().toggleBulletList().run(), List)}
		{@render tool('Numbered list', active('orderedList'), () => editor?.chain().focus().toggleOrderedList().run(), ListOrdered)}
		{@render tool('Quote', active('blockquote'), () => editor?.chain().focus().toggleBlockquote().run(), Quote)}
		{@render tool('Link', active('link'), openLink, Link2)}
		<span class="mx-1 h-5 w-px bg-border" aria-hidden="true"></span>
		{@render tool('Undo', false, () => editor?.chain().focus().undo().run(), Undo)}
		{@render tool('Redo', false, () => editor?.chain().focus().redo().run(), Redo)}
	</div>
	{#if linkOpen}
		<div class="flex flex-wrap items-center gap-2 border-b bg-muted/40 p-2">
			<Input
				class="h-8 min-w-0 flex-1"
				placeholder="https://example.org"
				aria-label="Link address"
				bind:value={linkUrl}
				onkeydown={(e) => {
					if (e.key === 'Enter') {
						e.preventDefault();
						applyLink();
					}
					if (e.key === 'Escape') linkOpen = false;
				}}
			/>
			<Button type="button" size="sm" onclick={applyLink}>{linkUrl.trim() ? 'Apply' : 'Remove link'}</Button>
			<Button type="button" size="sm" variant="ghost" onclick={() => (linkOpen = false)}>Cancel</Button>
		</div>
	{/if}
	<div bind:this={element}></div>
	<input type="hidden" {name} {value} />
</div>

<style>
	:global(.story-prose h2) {
		font-size: 1.25rem;
		font-weight: 600;
		margin: 1rem 0 0.5rem;
	}
	:global(.story-prose h3) {
		font-size: 1.05rem;
		font-weight: 600;
		margin: 0.75rem 0 0.25rem;
	}
	:global(.story-prose p) {
		margin: 0.5rem 0;
	}
	:global(.story-prose ul) {
		list-style: disc;
		padding-left: 1.5rem;
	}
	:global(.story-prose ol) {
		list-style: decimal;
		padding-left: 1.5rem;
	}
	:global(.story-prose blockquote) {
		border-left: 3px solid var(--border);
		padding-left: 1rem;
		color: var(--muted-foreground);
		font-style: italic;
	}
	:global(.story-prose a) {
		color: var(--primary);
		text-decoration: underline;
	}
</style>
