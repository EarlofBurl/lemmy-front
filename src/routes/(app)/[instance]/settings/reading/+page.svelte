<style>
	.settings-hint {
		margin: 0;
		color: var(--sx-gray-transparent-lighter-text);
		font-size: var(--sx-font-size-2);
	}
</style>

<Stack dir="c" gap={4} align="start">
	<h2>Read state</h2>
	<div class="mx-2 f-column gap-1">
		<Checkbox bind:checked={$markReadOnScroll}>Mark posts as read when you scroll past them</Checkbox>
		<Checkbox bind:checked={$markReadOnOpen}>Mark posts as read when you open them</Checkbox>
	</div>

	<h2>Comment sorting</h2>
	<CommentDefaultSortSettings />
	<p class="settings-hint">
		This local default is separate from <strong>Default Sort</strong> under Account, which is saved on your server.
	</p>

	<h2>Dates</h2>
	<div class="mx-2 f-column gap-1">
		<Checkbox bind:checked={$showRelativeDates}>Show relative dates</Checkbox>
	</div>
</Stack>

<script lang="ts">
	import { Stack, Checkbox } from 'sheodox-ui';
	import CommentDefaultSortSettings from '../CommentDefaultSortSettings.svelte';
	import { getSettingsContext } from '$lib/settings-context';

	const { markReadOnScroll, markReadOnOpen, showRelativeDates } = getSettingsContext();
</script>
