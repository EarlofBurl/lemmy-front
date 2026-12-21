<Layout size="narrow">
	<Stack dir="c" gap={2}>
		<h1 class="mb-0">Help</h1>

		<TabStrip {tabs} />

		<slot />
	</Stack>
</Layout>

<script lang="ts">
	import { Layout, Stack } from 'sheodox-ui';
	import TabStrip from '$lib/TabStrip.svelte';
	import { instance } from '$lib/profiles/profiles';

	$: tabs = [
		{
			title: 'General',
			href: `/${$instance}/help`
		},
		{
			title: 'Hotkeys',
			href: `/${$instance}/help/hotkeys`
		}
	];
</script>
