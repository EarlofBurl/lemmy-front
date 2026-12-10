<style>
	:root {
		--sxo-hue-gray: 280;
	}
</style>

<Toasts />

<Header slim={false} appName={config.siteName || 'Alexandrite'} href="/">
	<Logo slot="logo" size="large" />
</Header>

<slot />

<script lang="ts">
	import Logo from '$lib/Logo.svelte';
	import { Header, Toasts } from 'sheodox-ui';
	import { config } from '$lib/config';
</script>
