<style>
	:global(.layout.size-medium.inbox-layout) {
		display: flex;
		flex-direction: column;
		contain: inline-size;
		width: 100%;
		max-width: 80rem;
		min-width: 0;
		height: calc(100vh - var(--app-header-height));
	}
</style>

<Layout size="medium" cl="inbox-layout">
	<slot />
</Layout>

<script lang="ts">
	import { Layout } from 'sheodox-ui';
</script>
