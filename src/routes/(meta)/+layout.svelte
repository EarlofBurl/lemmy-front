<style>
	:root {
		--sxo-hue-gray: 280;
	}
</style>

<Toasts />

<Header slim={true} appName={config.siteName || 'Alexandrite'} href="/">
	<Logo slot="logo" />
	<div slot="headerEnd" class="f-row align-items-center">
		<WindowControls />
	</div>
</Header>

<slot />

<script lang="ts">
	import Logo from '$lib/Logo.svelte';
	import { Header, Toasts } from 'sheodox-ui';
	import { config } from '$lib/config';
	import WindowControls from '$lib/WindowControls.svelte';
</script>
