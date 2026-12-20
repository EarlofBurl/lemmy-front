<style lang="scss">
	button {
		margin: 0;
		padding: 0.45rem 0.8rem;
		border-radius: 999px;
		background: transparent;
		box-shadow: none;
		color: var(--sx-text-color);
		font-weight: 600;
		white-space: nowrap;
		opacity: 0.72;
		text-shadow: none;
		transition:
			color 0.15s,
			background 0.15s,
			opacity 0.15s;

		&:hover:not(:disabled) {
			background: transparent;
			color: var(--sx-text-color);
		}

		&[aria-pressed='true'] {
			background: var(--sx-gray-transparent);
			box-shadow: inset 0 0 0 1px var(--sx-blue-300);
			color: var(--sx-blue-300);
			opacity: 1;

			&:hover:not(:disabled) {
				background: var(--sx-gray-transparent-light);
				color: var(--sx-blue-300);
			}

			// A disabled option can still be the current URL selection.
			&:disabled {
				background: var(--sx-gray-transparent) !important;
				color: var(--sx-blue-300) !important;
			}
		}
	}

	:global(.sx-theme-light) button[aria-pressed='true'] {
		box-shadow: inset 0 0 0 1px var(--sx-blue-600);
		color: var(--sx-blue-600);

		&:hover:not(:disabled),
		&:disabled {
			color: var(--sx-blue-600);
		}

		&:disabled {
			color: var(--sx-blue-600) !important;
		}
	}
</style>

<button {...$$restProps} type="button" class="button filter-button" {disabled} aria-pressed={selected} on:click>
	<slot />
</button>

<script lang="ts">
	export let selected = false;
	export let disabled = false;
</script>
