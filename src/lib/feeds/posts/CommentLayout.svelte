<style>
	.container {
		width: 50rem;
		max-width: 100%;
		margin: 0 auto;
	}
	.card {
		border: 1px solid var(--sx-gray-transparent);
	}
	.keyboard-selected {
		outline: 2px solid var(--sx-input-focus-color);
		outline-offset: -2px;
	}
</style>

{#if $postPreviewLayout === 'CARD'}
	<div class="container pb-4" class:keyboard-selected={keyboardSelected}>
		<div class="card comment-card p-2">
			<slot />
		</div>
	</div>
{:else}
	<div class:keyboard-selected={keyboardSelected}>
		<slot />
	</div>
{/if}
{#if !lastOfList && $postPreviewLayout !== 'CARD'}
	<hr class="w-100" />
{/if}

<script lang="ts">
	import { getSettingsContext } from '$lib/settings-context';

	export let lastOfList: boolean;
	export let keyboardSelected = false;

	const { postPreviewLayout } = getSettingsContext();
</script>
