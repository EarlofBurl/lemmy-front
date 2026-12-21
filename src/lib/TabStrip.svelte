<style>
	.tab-scroller {
		max-width: 100%;
		overflow-x: auto;
		overflow-y: hidden;
		overscroll-behavior-x: contain;
	}
	.tab-scroller :global(.tab-list) {
		width: max-content;
		min-width: 100%;
		flex-wrap: nowrap;
	}
	.tab-scroller :global(.tab-list) :global(li) {
		flex: 0 0 auto;
	}
	.tab-scroller :global(.tab-list) :global(.button) {
		white-space: nowrap;
	}
</style>

{#if scrollable}
	<div class="tab-scroller" bind:this={tabScroller}>
		<LinkTabList {tabs} {selectedTab} />
	</div>
{:else}
	<LinkTabList {tabs} {selectedTab} />
{/if}

<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { LinkTabList } from 'sheodox-ui';
	import { onMount, tick } from 'svelte';

	export let tabs: { title: string; href: string }[];
	// Navigation owns selection; parents may bind to observe the current route.
	export let selectedTab = typeof location === 'undefined' ? '' : location.pathname;
	export let scrollable = false;

	let tabScroller: HTMLDivElement | undefined;

	afterNavigate(() => {
		selectedTab = location.pathname;
	});

	onMount(() => {
		if (!scrollable) {
			return;
		}
		window.addEventListener('resize', scrollSelectedTabIntoView);
		return () => window.removeEventListener('resize', scrollSelectedTabIntoView);
	});

	// Scroll only the tab strip's horizontal offset. Using scrollIntoView here
	// could also move the page vertically when a tab route is opened.
	$: if (tabScroller && selectedTab && tabs) {
		void tick().then(scrollSelectedTabIntoView);
	}

	function scrollSelectedTabIntoView() {
		if (!tabScroller) {
			return;
		}
		const selected = tabScroller.querySelector<HTMLElement>('a.selected');
		if (!selected) {
			return;
		}

		const scrollerBounds = tabScroller.getBoundingClientRect();
		const selectedBounds = selected.getBoundingClientRect();
		if (selectedBounds.left < scrollerBounds.left) {
			tabScroller.scrollLeft -= scrollerBounds.left - selectedBounds.left;
		} else if (selectedBounds.right > scrollerBounds.right) {
			tabScroller.scrollLeft += selectedBounds.right - scrollerBounds.right;
		}
	}
</script>
