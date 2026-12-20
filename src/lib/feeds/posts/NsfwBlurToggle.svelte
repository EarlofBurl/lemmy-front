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
		<FilterButton
			selected={blurEnabled}
			disabled={settingBlur}
			on:click={toggleBlur}
			aria-label="NSFW blur"
			aria-description={tooltip}
		>
			<Icon icon="eye-slash" />
			<span class="nsfw-blur-label">NSFW blur</span>
		</FilterButton>
	</span>
</Tooltip>

<script lang="ts">
	import { Icon, Tooltip } from 'sheodox-ui';
	import FilterButton from '$lib/FilterButton.svelte';
	import { getSettingsContext, nextNsfwQuickBlur, NSFWHandlingOptions } from '$lib/settings-context';

	const { nsfwImageHandling, nsfwQuickBlur } = getSettingsContext();

	$: settingBlur = $nsfwImageHandling === 'BLUR';
	$: blurEnabled = $nsfwQuickBlur || settingBlur;
	$: basisLabel =
		NSFWHandlingOptions.find((option) => option.value === $nsfwImageHandling)?.label ?? $nsfwImageHandling;
	$: tooltip = settingBlur
		? 'Blur is already enabled in Settings. Change the Settings mode to use the temporary override.'
		: $nsfwQuickBlur
		? `Quick blur is on. Your Settings mode (${basisLabel}) is unchanged; click to restore it. ${
				$nsfwImageHandling === 'SHOW'
					? 'Post text remains visible.'
					: 'Post-content visibility still follows that mode.'
		  }`
		: `Quick blur is off. Current Settings mode: ${basisLabel}. Click to blur NSFW images temporarily without changing this setting.`;

	function toggleBlur() {
		$nsfwQuickBlur = nextNsfwQuickBlur($nsfwQuickBlur, $nsfwImageHandling);
	}
</script>
