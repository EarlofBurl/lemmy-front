<style lang="scss">
	.window-controls {
		display: flex;
		flex-direction: row;
		margin-left: var(--sx-spacing-2);
	}

	.window-controls button {
		width: 2.2rem;
		height: 2.2rem;
		display: flex;
		align-items: center;
		justify-content: center;
		background: transparent;
		border: none;
		border-radius: var(--sx-border-radius, 4px);
		color: var(--sx-text-color);
		cursor: pointer;
	}

	.window-controls button:hover {
		background-color: var(--sx-gray-transparent-light);
	}

	.window-controls button.close:hover {
		background-color: var(--sx-red);
		color: #fff;
	}
</style>

{#if isTauri}
	<div class="window-controls">
		<button title="Minimize" on:click={minimize}><Icon icon="window-minimize" /></button>
		<button title="Maximize" on:click={toggleMaximize}><Icon icon="square" /></button>
		<button title="Close" class="close" on:click={close}><Icon icon="xmark" /></button>
	</div>
{/if}

<script lang="ts">
	import { Icon } from 'sheodox-ui';
	import { onMount } from 'svelte';
	import { getCurrentWindow } from '@tauri-apps/api/window';
	import { isTauri } from './tauri';

	// the window is borderless; the header the controls sit in doubles as
	// the drag region (tauri's injected script checks this attribute on mousedown)
	onMount(() => {
		document.querySelector('header')?.setAttribute('data-tauri-drag-region', '');
	});

	function minimize() {
		getCurrentWindow().minimize();
	}

	function toggleMaximize() {
		getCurrentWindow().toggleMaximize();
	}

	function close() {
		getCurrentWindow().close();
	}
</script>
