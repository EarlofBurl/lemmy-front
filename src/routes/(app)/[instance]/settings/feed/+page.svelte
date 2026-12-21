<style>
	.filter-hint {
		margin: 0;
		color: var(--sx-gray-transparent-lighter-text);
		font-size: var(--sx-font-size-2);
	}
</style>

<Stack dir="c" gap={4} align="start">
	<h2>Feed &amp; post layouts</h2>
	<FeedLayoutSettings />
	<FeedPostLayoutSettings />

	<h2>Local NSFW handling</h2>
	<DescriptiveToggles legend="NSFW Thumbnails" options={NSFWHandlingOptions} bind:group={$nsfwImageHandling} />
	<p class="filter-hint">
		The toolbar NSFW blur button is a temporary display override. It does not change this setting or the post-content
		visibility rules above. This local option is separate from <strong>Show NSFW content</strong> under Account, which is
		saved on the server.
	</p>

	<h2>Keyword filter</h2>
	<div class="mx-2 f-column gap-1">
		<label for="post-filter-keywords" class="fw-bold"
			>Hide posts matching these keywords (one per line, <code>/regex/</code> allowed; matches title, url, community, author)</label
		>
		<textarea id="post-filter-keywords" rows="4" bind:value={$postFilterKeywords}></textarea>
		<p class="filter-hint">
			Examples: <code>meme</code> hides every post containing "meme", <code>/politik/i</code> hides case-insensitive matches.
			The list is empty by default, only lines you type here filter anything.
		</p>
	</div>
</Stack>

<script lang="ts">
	import { Stack } from 'sheodox-ui';
	import FeedLayoutSettings from '$lib/FeedLayoutSettings.svelte';
	import DescriptiveToggles from '$lib/DescriptiveToggles.svelte';
	import FeedPostLayoutSettings from '../FeedPostLayoutSettings.svelte';
	import { getSettingsContext, NSFWHandlingOptions } from '$lib/settings-context';

	const { nsfwImageHandling, postFilterKeywords } = getSettingsContext();
</script>
