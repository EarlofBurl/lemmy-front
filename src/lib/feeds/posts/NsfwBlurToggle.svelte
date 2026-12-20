<style>
	.nsfw-blur-toggle {
		display: inline-flex;
	}
	.nsfw-blur-toggle :global(.filter-button) {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.45rem 0.65rem;
	}
	@media (max-width: 850px) {
		.nsfw-blur-label {
			display: none;
		}
	}
</style>

<Tooltip>
	<span slot="tooltip">{tooltip}</span>
	<span class="nsfw-blur-toggle">
		<FilterButton selected={blurEnabled} on:click={toggleBlur} aria-label="NSFW blur">
			<Icon icon="eye-slash" />
			<span class="nsfw-blur-label">NSFW blur</span>
		</FilterButton>
	</span>
</Tooltip>

<script lang="ts">
	import { Icon, Tooltip } from 'sheodox-ui';
	import FilterButton from '$lib/FilterButton.svelte';
	import { getSettingsContext, nextNsfwBlurSetting } from '$lib/settings-context';

	const { nsfwImageHandling } = getSettingsContext();

	$: blurEnabled = $nsfwImageHandling === 'BLUR';
	$: tooltip = blurEnabled
		? 'NSFW images are blurred until hovered. Click to hide them behind a Show NSFW button.'
		: $nsfwImageHandling === 'SHOW'
		? 'NSFW images and post contents are currently shown. Click to blur images until hovered and hide post contents by default.'
		: 'NSFW images are hidden. Click to blur them until hovered instead.';

	function toggleBlur() {
		$nsfwImageHandling = nextNsfwBlurSetting($nsfwImageHandling);
	}
</script>
