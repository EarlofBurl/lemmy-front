<style lang="scss">
	.virtual-feed-root {
		position: relative;
		// VirtualFeed restores scroll positions itself. Native anchors would
		// apply a second adjustment when keyed rows are inserted or removed.
		overflow-anchor: none;
		* {
			overflow-anchor: none;
		}
	}
	.virtual-feed {
		position: relative;
		contain: layout;
	}
</style>

<!-- Keep the estimated full feed height on the root itself. This preserves the
	scroll area and keeps sticky toolbars inside their parent for the whole feed. -->
<div
	class="virtual-feed-root"
	bind:this={virtualFeedRootEl}
	use:initScrollContainer
	style:min-height="{feedMaxHeight}px"
>
	<div class="virtual-feed" bind:this={virtualFeedWindowEl} data-virtual-feed-size={feedSize}>
		<div class="virtual-feed-content f-column" data-virtual-feed-rendered-count={visibleIndices.length}>
			{#each visibleIndices as index (index)}
				<div use:observeFeedElement={index} data-virtual-feed-content-index={index}>
					<slot {index} />
				</div>
			{/each}
		</div>
		<InfiniteFeed {endOfFeed} {feedEndIcon} {feedEndMessage} {loading} {loadMoreFailed} on:more>
			<div slot="feed-end-banner">
				<slot name="feed-end-banner" />
			</div>
		</InfiniteFeed>
	</div>
</div>

<script lang="ts">
	import { onDestroy, createEventDispatcher, setContext, tick } from 'svelte';
	import { browser } from '$app/environment';
	import InfiniteFeed from './feeds/posts/InfiniteFeed.svelte';
	import { Throttler } from './utils';
	import {
		_BUFFER_CONTEXT_KEY,
		averageFeedHeight,
		captureFeedAnchor,
		compensateScrollTop,
		findFeedIndexAtHeight,
		getFeedAvailableHeight,
		getVirtualFeedScrollableElement,
		remapFeedHeights,
		restoreFeedAnchor,
		sumFeedHeights,
		type FeedScrollAnchor,
		type VirtualFeedAPI
	} from './virtual-feed';
	import { writable } from 'svelte/store';
	import { recordDiagnostic } from './freeze-diagnostics';

	const dispatch = createEventDispatcher<{
			more: void;
		}>(),
		INITIAL_MINIMUM_RENDER_ITEMS = 10,
		// numberOfItemsTorender = number of items that fit in: (viewportHeight * OVERSCAN_FACTOR)
		// we want to render more items than actually fit on the screen, so that we can throttle the
		// scroll event handler without the user seeing a blank feed unless they scroll fast
		OVERSCAN_FACTOR = 3;

	// create a store in context that can be used as a temporary storage location for
	// anything in the feed, so data isn't lost by scrolling
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	setContext(_BUFFER_CONTEXT_KEY, writable<Record<string, any>>({}));

	export let endOfFeed: boolean;
	export let loading: boolean;
	export let loadMoreFailed: boolean;
	export let feedEndMessage: string;
	export let feedEndIcon: string;

	// number of items in the entire feed
	export let feedSize: number;
	// Optional stable, unique keys in feed order. When provided, measured heights
	// and the scroll anchor follow their items instead of their numeric indices.
	export let feedKeys: string[] | undefined = undefined;
	// the number of items the virtural viewport scrolls by when shifting
	// export let scrollAmount = 1;
	// how many items away from the bottom of the feed before we want to alert
	// the parent component that more data should be loaded
	export let moreBufferItems = 10;

	export const api: VirtualFeedAPI = {
		scrollToIndex: (index: number) => {
			// keep within the boundaries
			if (index < 0) {
				index = 0;
			} else if (index + 1 > feedSize) {
				index = feedSize - 1;
			}

			// guess at the position of the item based on averages if we don't know it yet
			const avg = getAverageHeight();
			let heightAtIndex = 0;

			for (let i = 0; i < index; i++) {
				const itemEstimatedHeight = getItemHeightEstimate(i, avg);
				heightAtIndex += itemEstimatedHeight;
			}

			// need to make sure we will actually have enough space for this to be scrolled to,
			// or it'll stop scrolling somewhere along the way

			(scrollContainer || window).scrollTo({
				top: heightAtIndex + virtualFeedRootEl.offsetTop
			});

			computeViewportItems();
		}
	};

	// the index of the first item currently rendered
	let startIndex = 0;
	let length = Math.min(feedSize, 20);
	// the height of the entire feed at its biggest size, used to maintain
	// the size of the scroll area when scrolling back up, so the scrollbar
	// doesn't shrink as you scroll up
	let feedMaxHeight = 0;
	// which element we are trying to render at the top of the viewport,
	// used to fix scrolling when items above the viewport change in height
	export let viewportTopIndex = 0;
	let virtualFeedRootEl: HTMLElement;
	let virtualFeedWindowEl: HTMLElement;
	// cache last known sizes of elements, so we know how to reposition the feed
	// as items stop being rendered
	let lastKnownElementHeights = new Map<number, number>();
	let currentFeedKeys: string[] = [],
		feedKeyRevision = 0;

	// Once enough items have been measured, filtering must not make the feed
	// fall back to its initial measurement state.
	let hadInitialMeasurement = false;
	$: if (!hadInitialMeasurement && lastKnownElementHeights.size >= INITIAL_MINIMUM_RENDER_ITEMS) {
		hadInitialMeasurement = true;
	}
	$: reconcileFeedKeys(feedKeys);
	// if we've measured the first few items, re-render just once to figure out
	// how many we actually should show, now that we can estimate an average height
	let firstRerenderDone = false;
	$: if (!firstRerenderDone && hadInitialMeasurement) {
		firstRerenderDone = true;
		computeViewportItems();
	}

	$: visibleIndices = calculateVisibleIndices(startIndex, feedSize, length);
	// the size of all known (and guess at unknown) items. used to keep a consistent
	// scrollable area, otherwise if you scroll back up your scrollbar shrinks,
	// and we wouldn't be able to arbitrarily scroll by index to unseen items
	$: feedMaxHeight = sumFeedHeights(lastKnownElementHeights, feedSize);

	function updateRenderedWindowPosition() {
		if (!virtualFeedWindowEl) {
			return;
		}
		// the Y transform used to push down the feed to its expected position
		const top = sumHeights(lastKnownElementHeights, startIndex);
		virtualFeedWindowEl.style.top = top + 'px';
		recordDiagnostic('virtual-position', { startIndex, top, mapSize: lastKnownElementHeights.size });
	}

	let scrollContainer: HTMLElement | null = null;
	let mounted = false;

	function initScrollContainer(el: HTMLElement) {
		scrollContainer = getVirtualFeedScrollableElement(el);

		(scrollContainer || window).addEventListener('scroll', scheduleViewportItemsCalculation);
		computeViewportItems();
		mounted = true;
	}

	function sumHeights(heights: Map<number, number>, indexMax = feedSize, startIndex = 0) {
		return sumFeedHeights(heights, feedSize, indexMax, startIndex);
	}

	function getScrollTop() {
		return scrollContainer?.scrollTop ?? window.scrollY;
	}

	function setScrollTop(top: number) {
		if (scrollContainer) {
			scrollContainer.scrollTop = top;
		} else {
			window.scrollTo({ top });
		}
	}

	function observeFeedElement(el: HTMLElement, index: number) {
		const resizeObserver = new ResizeObserver((entries) => {
			const height = entries[0].borderBoxSize[0].blockSize,
				lastHeight = lastKnownElementHeights.get(index);
			recordDiagnostic('virtual-resize', {
				index,
				height,
				lastHeight: lastHeight ?? -1,
				firstRerenderDone,
				mapSize: lastKnownElementHeights.size
			});
			lastKnownElementHeights.set(index, height);
			// if we're waiting for element heights, immediately set it,
			// but we don't want to get too hasty and set this all the time
			if (!firstRerenderDone) {
				lastKnownElementHeights = lastKnownElementHeights;
			}

			if (typeof lastHeight === 'number' && (lastHeight > 0 || height > 0)) {
				if (lastHeight !== height) {
					updateRenderedWindowPosition();
				}

				// check if there's a significant change in height, then try to re-compute the items to show in the feed
				if (Math.min(height, lastHeight) / Math.max(height, lastHeight) < 0.5) {
					if (firstRerenderDone) {
						lastKnownElementHeights = lastKnownElementHeights;
					}
					// run immediately, so we know an updated viewportTopIndex, otherwise it can introduce jank when
					// something changes height drastically (like 160 to 1200 px because an image loaded a moment later)
					// causing us to change scroll by a lot, if the user has already scrolled we need to not change scrollTop
					computeViewportItems();
				}

				// shift the viewport by the changed amount so resized items don't cause things to jump
				const additionalHeight = height - lastHeight;
				if (additionalHeight && index < viewportTopIndex) {
					const before = scrollContainer?.scrollTop ?? window.scrollY;
					recordDiagnostic('virtual-scroll-adjust-start', {
						index,
						additionalHeight,
						before,
						viewportTopIndex,
						target: scrollContainer ? 'container' : 'window'
					});
					compensateScrollTop(additionalHeight, getScrollTop, setScrollTop);
					recordDiagnostic('virtual-scroll-adjust-end', {
						index,
						after: scrollContainer?.scrollTop ?? window.scrollY
					});
				}
			}
		});

		resizeObserver.observe(el);

		return {
			destroy: () => {
				resizeObserver.disconnect();
			}
		};
	}

	function calculateVisibleIndices(topRenderedIndex: number, feedSize: number, length: number) {
		if (!hadInitialMeasurement) {
			length = INITIAL_MINIMUM_RENDER_ITEMS;
		}
		const renderableSize = Math.min(length, feedSize - topRenderedIndex);
		if (renderableSize <= 0) {
			return [];
		}
		const indices = Array(renderableSize);

		for (let i = 0; i < renderableSize; i++) {
			indices[i] = topRenderedIndex + i;
		}
		return indices;
	}

	// if the feed size has changed drastically, we need to try re-rendering,
	// because if it was 0 before, nothing is visible until we retry calculations
	$: if (feedSize) {
		scheduleViewportItemsCalculation();
	}

	function safeSetTopIndex(newIndex: number) {
		// clamp to valid values
		startIndex = Math.min(feedSize, Math.max(0, newIndex));
		updateRenderedWindowPosition();
	}

	function getAverageHeight() {
		return averageFeedHeight(lastKnownElementHeights);
	}

	function findIndexAtHeight(top: number) {
		return findFeedIndexAtHeight(lastKnownElementHeights, feedSize, top);
	}

	function reconcileFeedKeys(newKeys: string[] | undefined) {
		if (
			!newKeys ||
			(newKeys.length === currentFeedKeys.length && newKeys.every((key, index) => key === currentFeedKeys[index]))
		) {
			return;
		}
		const oldKeys = currentFeedKeys,
			revision = ++feedKeyRevision;
		currentFeedKeys = [...newKeys];

		if (oldKeys.length === 0) {
			return;
		}

		const oldKeySet = new Set(oldKeys),
			hasOverlap = newKeys.some((key) => oldKeySet.has(key));
		if (!hasOverlap) {
			// A completely different data set (for example another inbox filter)
			// must not inherit heights or the measurement state of the old one.
			lastKnownElementHeights = new Map();
			hadInitialMeasurement = false;
			firstRerenderDone = false;
			startIndex = 0;
			viewportTopIndex = 0;
			length = Math.min(feedSize, 20);
			if (mounted) {
				setScrollTop(virtualFeedRootEl.offsetTop);
				updateRenderedWindowPosition();
				scheduleViewportItemsCalculation();
			}
			return;
		}

		const anchor: FeedScrollAnchor | undefined = mounted
			? captureFeedAnchor(oldKeys, lastKnownElementHeights, getScrollTop() - virtualFeedRootEl.offsetTop)
			: undefined;
		lastKnownElementHeights = remapFeedHeights(oldKeys, newKeys, lastKnownElementHeights);
		if (!anchor || !mounted) {
			return;
		}

		// Wait for the new feed height and rows to reach the DOM before scrolling,
		// otherwise the browser can clamp the restored position to the old height.
		void tick().then(() => {
			if (revision !== feedKeyRevision || !mounted) {
				return;
			}
			const restored = restoreFeedAnchor(currentFeedKeys, lastKnownElementHeights, anchor);
			startIndex = Math.min(feedSize, Math.max(0, restored.index));
			viewportTopIndex = restored.index;
			setScrollTop(virtualFeedRootEl.offsetTop + restored.top);
			updateRenderedWindowPosition();
			recordDiagnostic('virtual-key-anchor', {
				key: anchor.key,
				fromIndex: anchor.index,
				toIndex: restored.index,
				top: restored.top,
				mapSize: lastKnownElementHeights.size
			});
			computeViewportItems();
		});
	}

	function requestMore() {
		if (!endOfFeed && !loading) {
			dispatch('more');
		}
	}

	function computeViewportItems() {
		if (!mounted) {
			return;
		}

		recordDiagnostic('virtual-compute-start', {
			feedSize,
			startIndex,
			length,
			viewportTopIndex,
			mapSize: lastKnownElementHeights.size,
			scrollTop: scrollContainer?.scrollTop ?? window.scrollY
		});

		let viewportTop: number;

		if (scrollContainer) {
			viewportTop = scrollContainer.scrollTop;
		} else {
			viewportTop = window?.visualViewport?.pageTop ?? 0;
		}

		const { offsetTop: rootTop } = virtualFeedRootEl,
			averageHeight = getAverageHeight(),
			// how much height we have to work with
			availableHeight = getFeedAvailableHeight(scrollContainer, window.innerHeight, window.visualViewport?.height),
			// subtract one, because one == the amount that fits on screen, we're dividing the
			// remainder evenly to find how much to overscan by on each side
			overscanFactorEachSide = Math.floor((OVERSCAN_FACTOR - 1) / 2),
			overscanPxEachSide = overscanFactorEachSide * availableHeight,
			// try rendering enough content to fill this height
			overscanHeight = availableHeight * OVERSCAN_FACTOR,
			// what the `top` is of the start of the overscan area
			overscanStartTop = viewportTop - rootTop - overscanPxEachSide,
			// the first item we render is the item that's visible at this height
			topIndex = findIndexAtHeight(overscanStartTop),
			// the `top` to use to position the first rendered item properly
			topIndexTop = sumHeights(lastKnownElementHeights, topIndex);

		// track what's at the top of the viewport, used by consumers of VirtualFeed
		const visibleTopIndex = findIndexAtHeight(viewportTop - rootTop),
			visibleTopIndexTop = sumHeights(lastKnownElementHeights, visibleTopIndex);

		// use -1 if they're scrolled above the container, so if you scroll up
		// past the comments to the post, hitting "next comment" will bring you
		// to comment index 0 instead of 1, as index 0 isn't yet at the top
		viewportTopIndex =
			viewportTop - rootTop < 0
				? -1
				: // if we've scrolled past the element at all, target the next one
				  visibleTopIndex + (visibleTopIndexTop < viewportTop - rootTop ? 1 : 0);

		if (!hadInitialMeasurement) {
			recordDiagnostic('virtual-compute-wait', {
				feedSize,
				mapSize: lastKnownElementHeights.size,
				viewportTopIndex
			});
			// if we haven't seen enough elements to measure, just try and get more
			if (feedSize < INITIAL_MINIMUM_RENDER_ITEMS) {
				requestMore();
			}

			return;
		}

		let numItemsFitOnScreen = 0,
			// If the first rendered item is very tall, we need to compensate
			// for how much of it is above what we wanted to render, otherwise it
			// won't show enough items and risks getting stuck, and the feed won't scroll.
			//
			// For an exaggerated example: if the viewport is 1000px tall, overscan wants to
			// render 3000px of content, but if the first item is 5000px tall, no matter how
			// far past it you scroll, it'll always be the only thing in the feed, and without
			// compensating for how far past it you've scrolled it'd always immediately pass
			// the overscanHeight threshold and nothing else would ever render below this,
			// and you couldn't scroll down anymore.
			contentHeight = topIndexTop - overscanStartTop;

		for (let i = topIndex; i < feedSize; i++) {
			numItemsFitOnScreen++;
			const itemEstimatedHeight = getItemHeightEstimate(i, averageHeight);
			contentHeight += itemEstimatedHeight;
			if (contentHeight > overscanHeight) {
				break;
			}
		}

		// want to overscan a bit, start 25% earlier, and go for 25% longer,
		// and since this is length, it's 150%;
		length = numItemsFitOnScreen;

		safeSetTopIndex(topIndex);

		if (startIndex + length >= feedSize - moreBufferItems) {
			requestMore();
		}
		recordDiagnostic('virtual-compute-end', {
			feedSize,
			startIndex,
			length,
			viewportTopIndex,
			feedMaxHeight,
			mapSize: lastKnownElementHeights.size,
			scrollTop: scrollContainer?.scrollTop ?? window.scrollY
		});
	}

	function getItemHeightEstimate(i: number, averageHeight: number) {
		const hadEstimate = lastKnownElementHeights.has(i);
		const estimate = lastKnownElementHeights.get(i) ?? averageHeight;
		if (!hadEstimate) {
			recordDiagnostic('virtual-estimate', { index: i, estimate, averageHeight });
		}
		// set the last known height to this, if we used the average height it could be
		// wrong, and if we set it we'll know it changed considerably once we know the size,
		// and can trigger a re-render
		lastKnownElementHeights.set(i, estimate);
		return estimate;
	}

	const renderThrottled = new Throttler(() => {
		computeViewportItems();
	}, 20);

	function scheduleViewportItemsCalculation() {
		renderThrottled.run();
	}

	onDestroy(() => {
		if (!browser) {
			return;
		}
		mounted = false;

		(scrollContainer || window).removeEventListener('scroll', scheduleViewportItemsCalculation);
	});
</script>
