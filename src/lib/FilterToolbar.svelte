<style>
	.filter-toolbar {
		box-sizing: border-box;
		width: 100%;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: center;
		gap: 1rem;
	}
	.filter-toolbar.two-columns {
		grid-template-columns: minmax(0, 1fr) auto;
	}
	.filter-toolbar.one-column {
		grid-template-columns: minmax(0, 1fr);
	}
	.filter-toolbar.sticky {
		position: sticky;
		top: 0;
		z-index: 30;
		background: var(--sx-gray-875);
	}

	/* Slotted forms and zones keep their own DOM order. In particular, this
		preserves the responsive link order in the Communities toolbar. */
	.filter-toolbar :global(.filter-form) {
		display: contents;
	}
	.filter-toolbar :global(.filter-start) {
		grid-column: 1;
		grid-row: 1;
		justify-self: start;
		min-width: 0;
	}
	.filter-toolbar :global(.filter-center) {
		grid-column: 2;
		grid-row: 1;
		justify-self: center;
		min-width: 0;
	}
	.filter-toolbar :global(.filter-end) {
		grid-column: 3;
		grid-row: 1;
		justify-self: end;
		min-width: 0;
	}
	.filter-toolbar.two-columns :global(.filter-end) {
		grid-column: 2;
	}
	.filter-toolbar.one-column :global(.filter-start),
	.filter-toolbar.one-column :global(.filter-center),
	.filter-toolbar.one-column :global(.filter-end) {
		grid-column: 1;
	}

	@media (max-width: 700px) {
		.filter-toolbar:not(.one-column) {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.filter-toolbar :global(.filter-start) {
			grid-column: 1;
			grid-row: 1;
		}
		.filter-toolbar :global(.filter-end) {
			grid-column: 2;
			grid-row: 1;
		}
		.filter-toolbar :global(.filter-center) {
			grid-column: 1 / -1;
			grid-row: 2;
			justify-self: center;
		}
		.filter-toolbar.one-column :global(.filter-end) {
			grid-column: 1;
			grid-row: 2;
		}
		.filter-toolbar.one-column :global(.filter-center) {
			grid-column: 1;
			grid-row: 3;
		}
	}
	@media (max-width: 400px) {
		.filter-toolbar:not(.one-column) {
			grid-template-columns: minmax(0, 1fr);
		}
		.filter-toolbar :global(.filter-start) {
			grid-column: 1 / -1;
			grid-row: 1;
		}
		.filter-toolbar :global(.filter-end) {
			grid-column: 1 / -1;
			grid-row: 2;
			justify-self: end;
		}
		.filter-toolbar :global(.filter-center) {
			grid-column: 1 / -1;
			grid-row: 3;
			justify-self: center;
		}
	}
</style>

<div
	class="filter-toolbar {cl}"
	class:sticky
	class:two-columns={columns === 'two'}
	class:one-column={columns === 'one'}
>
	<slot />
</div>

<script lang="ts">
	export let cl = '';
	export let sticky = false;
	export let columns: 'three' | 'two' | 'one' = 'three';
</script>
