<Stack dir="c" gap={4} align="start">
	<h2>Text &amp; theme</h2>
	<Fieldset legend="Text Size">
		<ThemeSlider label="Text size (%)" min={75} max={125} step={5} bind:value={$fontScale} />
	</Fieldset>
	<div class="f-row gap-4 f-wrap align-items-start">
		<ThemeSettings />
	</div>
</Stack>

<script lang="ts">
	import { Stack, Fieldset } from 'sheodox-ui';
	import ThemeSettings from '../ThemeSettings.svelte';
	import ThemeSlider from '../ThemeSlider.svelte';
	import { getSettingsContext } from '$lib/settings-context';

	const { fontScale } = getSettingsContext();
</script>
