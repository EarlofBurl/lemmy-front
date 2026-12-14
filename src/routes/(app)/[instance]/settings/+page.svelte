<style>
	.filter-hint {
		margin: 0;
		color: var(--sx-gray-transparent-lighter-text);
		font-size: var(--sx-font-size-2);
	}
</style>

<Stack dir="c" gap={4} align="start">
	<div class="mx-2 f-column gap-1">
		<Checkbox bind:checked={$navSidebarDocked} on:change={onSidebarDockChange}>Keep navigation sidebar open</Checkbox>
		<Checkbox bind:checked={$loadImagesAsWebp}>Load images as <code>.webp</code></Checkbox>
		<Checkbox bind:checked={$showModlogWarning}>Show modlog content warning</Checkbox>
		<Checkbox bind:checked={$showRelativeDates}>Show relative dates</Checkbox>
		<Checkbox bind:checked={$markReadOnScroll}>Mark posts as read when you scroll past them</Checkbox>
		<Checkbox bind:checked={$markReadOnOpen}>Mark posts as read when you open them</Checkbox>
		{#if isModerator}
			<Checkbox bind:checked={$showModlogWarningModerated}
				>Show modlog content warning (for communities you moderate)</Checkbox
			>
		{/if}
	</div>
	<Fieldset legend="Text Size">
		<ThemeSlider label="Text size (%)" min={75} max={125} step={5} bind:value={$fontScale} />
	</Fieldset>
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
	<div class="f-row gap-4 f-wrap align-items-start">
		<ThemeSettings />
	</div>
	<DescriptiveToggles legend="NSFW Thumbnails" options={NSFWHandlingOptions} bind:group={$nsfwImageHandling} />
	<FeedPostLayoutSettings />
	<FeedLayoutSettings />
	<CommentDefaultSortSettings />
</Stack>

<script lang="ts">
	import { getSettingsContext, NSFWHandlingOptions } from '$lib/settings-context';
	import { Stack, Checkbox, Fieldset } from 'sheodox-ui';
	import FeedLayoutSettings from '$lib/FeedLayoutSettings.svelte';
	import DescriptiveToggles from '$lib/DescriptiveToggles.svelte';
	import FeedPostLayoutSettings from './FeedPostLayoutSettings.svelte';
	import ThemeSettings from './ThemeSettings.svelte';
	import ThemeSlider from './ThemeSlider.svelte';
	import CommentDefaultSortSettings from './CommentDefaultSortSettings.svelte';
	import { getAppContext } from '$lib/app-context';

	const { navSidebarOpen, siteMeta } = getAppContext();
	const {
		nsfwImageHandling,
		navSidebarDocked,
		loadImagesAsWebp,
		showModlogWarning,
		showModlogWarningModerated,
		showRelativeDates,
		postFilterKeywords,
		markReadOnScroll,
		markReadOnOpen,
		fontScale
	} = getSettingsContext();

	$: isModerator = !!$siteMeta.my_user?.moderates.length;

	function onSidebarDockChange() {
		// if they want it to always show, they probably want it open right now
		$navSidebarOpen = $navSidebarDocked;
	}
</script>
