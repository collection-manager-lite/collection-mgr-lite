<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { withToast } from '#lib/forms.ts';

	let { data } = $props();
	const rows = [
		{ key: 'thumb', label: 'Thumbnail', use: 'Lists and grids' },
		{ key: 'medium', label: 'Medium', use: 'Record page and website detail' },
		{ key: 'large', label: 'Large', use: 'Website zoom and download' }
	] as const;
</script>

<PageHeader title="Media sizes" description="The smaller copies made from every uploaded image. Originals are always kept untouched." helpTopic="settings-media-sizes" />

<form method="POST" action="?/save" use:enhance={withToast()} class="grid gap-4">
	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		{#each rows as r (r.key)}
			<div class="grid gap-3 md:grid-cols-[10rem_1fr_1fr] md:items-end">
				<div><p class="font-medium">{r.label}</p><p class="text-xs text-muted-foreground">{r.use}</p></div>
				<div class="grid gap-2">
					<Label for="{r.key}-edge">Longest edge (pixels)</Label>
					<Input id="{r.key}-edge" name="{r.key}-edge" type="number" min={50} max={8000} value={data.sizes[r.key].longEdge} />
				</div>
				<div class="grid gap-2">
					<Label for="{r.key}-format">Format</Label>
					<NativeSelect class="w-full" id="{r.key}-format" name="{r.key}-format" value={data.sizes[r.key].format}>
						<option value="webp">WebP (small files, recommended)</option>
						<option value="jpeg">JPEG (works everywhere)</option>
						<option value="avif">AVIF (smallest, slower to make)</option>
					</NativeSelect>
				</div>
			</div>
		{/each}
		<p class="text-sm text-muted-foreground">Location (GPS) and camera details are always removed from these copies, so they are safe to publish.</p>
		<label class="flex items-start gap-3 text-sm">
			<Switch name="allowPublicOriginal" checked={data.sizes.allowPublicOriginal} class="mt-0.5" />
			<span><span class="font-medium">Allow the public to download originals</span><br /><span class="text-muted-foreground">Off by default. Originals may contain location data.</span></span>
		</label>
		<div class="grid gap-3 border-t pt-4 md:grid-cols-[10rem_1fr_1fr] md:items-start">
			<div><p class="font-medium">Profile pictures</p><p class="text-xs text-muted-foreground">Staff pictures in the header and Users</p></div>
			<div class="grid gap-2">
				<Label for="avatar-size">Square size (pixels)</Label>
				<Input id="avatar-size" name="avatar-size" type="number" min={64} max={1024} value={data.sizes.avatar.size} />
				<p class="text-xs text-muted-foreground">256 at install. Applies to pictures uploaded after you save.</p>
			</div>
			<div class="grid gap-2">
				<Label for="avatar-max">Largest upload (MB)</Label>
				<Input id="avatar-max" name="avatar-max" type="number" min={1} max={50} value={data.sizes.avatar.maxUploadMb} />
				<p class="text-xs text-muted-foreground">10 at install. Phone photos are usually 2 to 6 MB.</p>
			</div>
		</div>
		<div class="grid gap-2 md:max-w-xs">
			<Label for="workers">Images made at the same time</Label>
			<Input id="workers" name="workers" type="number" min={1} max={8} value={data.sizes.workers} />
			<p class="text-xs text-muted-foreground">1 at install. Set it to the number of processors on your server to load large batches of photos faster; higher numbers use more memory.</p>
		</div>
	</section>
	<div class="flex flex-wrap justify-end gap-2">
		<Button type="submit" variant="outline" formaction="?/regenerate">Make all sizes again</Button>
		<Button type="submit">Save media sizes</Button>
	</div>
</form>
