<Stack dir="c" gap={4} align="start">
	<h2>Navigation &amp; images</h2>
	<div class="mx-2 f-column gap-1">
		<Checkbox bind:checked={$navSidebarDocked} on:change={onSidebarDockChange}>Keep navigation sidebar open</Checkbox>
		<Checkbox bind:checked={$loadImagesAsWebp}>Load images as <code>.webp</code></Checkbox>
	</div>

	<h2>Modlog warnings</h2>
	<div class="mx-2 f-column gap-1">
		<Checkbox bind:checked={$showModlogWarning}>Show modlog content warning</Checkbox>
		{#if isModerator}
			<Checkbox bind:checked={$showModlogWarningModerated}
				>Show modlog content warning (for communities you moderate)</Checkbox
			>
		{/if}
	</div>
</Stack>

<script lang="ts">
	import { Stack, Checkbox } from 'sheodox-ui';
	import { getSettingsContext } from '$lib/settings-context';
	import { getAppContext } from '$lib/app-context';

	const { navSidebarOpen, siteMeta } = getAppContext();
	const { navSidebarDocked, loadImagesAsWebp, showModlogWarning, showModlogWarningModerated } = getSettingsContext();

	$: isModerator = !!$siteMeta.my_user?.moderates.length;

	function onSidebarDockChange() {
		// if they want it to always show, they probably want it open right now
		$navSidebarOpen = $navSidebarDocked;
	}
</script>
