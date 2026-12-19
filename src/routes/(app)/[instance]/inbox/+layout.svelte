<style>
	:global(.inbox-layout) {
		display: flex;
		flex-direction: column;
		height: calc(100vh - var(--app-header-height));
	}
</style>

<Layout size="medium" cl="inbox-layout">
	<slot />
</Layout>

<script lang="ts">
	import { Layout } from 'sheodox-ui';
</script>
