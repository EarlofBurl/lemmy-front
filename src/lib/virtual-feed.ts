import type { Writable } from 'svelte/store';
import { getContext } from 'svelte';

// please don't use this directly, use `getVirtualFeedBuffer`
export const _BUFFER_CONTEXT_KEY = '__VF_BUFFER__';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type VirtualFeedBuffer = Writable<Record<string, any>>;

// VirtualFeed has a store in context for any temp data that needs to be
// restored when re-rendering things, so data isn't lost by scrolling,
// like reply text for a comment. keys should be unique enough there is no
// collision, use IDs and stuff in the keys.
export const getVirtualFeedBuffer = () => {
	return getContext<VirtualFeedBuffer>(_BUFFER_CONTEXT_KEY);
};

export interface VirtualFeedAPI {
	scrollToIndex: (index: number) => void;
}

export const getVirtualFeedScrollableElement = (el: HTMLElement) =>
	el.closest<HTMLElement>('.virtual-feed-scroll-container');

/** Apply a height compensation through the target's setter, including read-only window.scrollY. */
export function compensateScrollTop(
	additionalHeight: number,
	getTop: () => number,
	setTop: (top: number) => void
): void {
	setTop(getTop() + additionalHeight);
}

/** Use the actual scrollport height, falling back to the window for page-level feeds. */
export function getFeedAvailableHeight(
	scrollContainer: Pick<HTMLElement, 'clientHeight'> | null,
	windowHeight: number,
	visualViewportHeight?: number
): number {
	if (scrollContainer && scrollContainer.clientHeight > 0) {
		return scrollContainer.clientHeight;
	}
	return visualViewportHeight ?? windowHeight;
}

export type FeedElementHeights = Map<number, number>;

export interface FeedScrollAnchor {
	key: string;
	index: number;
	/** Offset inside the anchor element, relative to the feed root. */
	offset: number;
}

export function averageFeedHeight(heights: FeedElementHeights): number {
	if (heights.size === 0) {
		return 100;
	}
	let total = 0;
	for (const height of heights.values()) {
		total += height;
	}
	return total / heights.size;
}

/** Sum heights by index, using the average for entries not measured yet. */
export function sumFeedHeights(heights: FeedElementHeights, size: number, indexMax = size, startIndex = 0): number {
	const start = Math.max(0, startIndex),
		end = Math.min(Math.max(0, indexMax), size),
		rangeSize = end - start;
	if (rangeSize <= 0) {
		return 0;
	}

	let total = 0,
		missing = 0;
	if (rangeSize <= heights.size) {
		for (let i = start; i < end; i++) {
			const height = heights.get(i);
			if (height === undefined) {
				missing++;
			} else {
				total += height;
			}
		}
	} else {
		// Sparse maps must not cause an iteration over every missing index.
		let measured = 0;
		for (const [index, height] of heights) {
			if (index >= start && index < end) {
				total += height;
				measured++;
			}
		}
		missing = rangeSize - measured;
	}
	if (missing > 0) {
		total += averageFeedHeight(heights) * missing;
	}
	return total;
}

export function findFeedIndexAtHeight(heights: FeedElementHeights, size: number, top: number): number {
	let topSoFar = 0,
		average: number | undefined;
	for (let i = 0; i < size; i++) {
		const height = heights.get(i);
		if (height === undefined) {
			average ??= averageFeedHeight(heights);
			topSoFar += average;
		} else {
			topSoFar += height;
		}
		if (topSoFar > top) {
			return i;
		}
	}
	return size;
}

/** Move measured heights to their new indices without inventing measurements for new keys. */
export function remapFeedHeights(
	oldKeys: string[],
	newKeys: string[],
	heights: FeedElementHeights
): FeedElementHeights {
	const oldIndices = new Map(oldKeys.map((key, index) => [key, index] as const)),
		remapped: FeedElementHeights = new Map();
	newKeys.forEach((key, newIndex) => {
		const oldIndex = oldIndices.get(key),
			height = oldIndex === undefined ? undefined : heights.get(oldIndex);
		if (height !== undefined) {
			remapped.set(newIndex, height);
		}
	});
	return remapped;
}

/** Capture the visible item and its offset before a keyed feed changes. */
export function captureFeedAnchor(
	keys: string[],
	heights: FeedElementHeights,
	relativeTop: number
): FeedScrollAnchor | undefined {
	if (keys.length === 0) {
		return undefined;
	}
	const index = Math.max(0, Math.min(keys.length - 1, findFeedIndexAtHeight(heights, keys.length, relativeTop))),
		top = sumFeedHeights(heights, keys.length, index);
	return { key: keys[index], index, offset: relativeTop - top };
}

/**
 * Restore the anchor after a keyed feed changes. If the anchor itself was
 * removed, use the item now occupying its former index instead.
 */
export function restoreFeedAnchor(
	keys: string[],
	heights: FeedElementHeights,
	anchor: FeedScrollAnchor
): { index: number; top: number } {
	if (keys.length === 0) {
		return { index: 0, top: 0 };
	}
	const existingIndex = keys.indexOf(anchor.key),
		index = Math.max(0, Math.min(existingIndex >= 0 ? existingIndex : anchor.index, keys.length - 1));
	return {
		index,
		top: sumFeedHeights(heights, keys.length, index) + anchor.offset
	};
}

/** Clamp a keyboard selection after content changes without affecting feed scrolling. */
export function normalizeSelectionIndex(selected: number | null, size: number): number | null {
	if (selected === null || size <= 0) {
		return null;
	}
	return Math.max(0, Math.min(selected, size - 1));
}

/**
 * Move an independent keyboard selection relative to the first visible item
 * until an item is selected; repeated presses at either boundary stay there.
 */
export function nextSelectionIndex(
	selected: number | null,
	viewportTopIndex: number,
	delta: number,
	size: number
): number | null {
	if (size <= 0) {
		return null;
	}
	const base = selected ?? viewportTopIndex;
	return Math.max(0, Math.min(base + delta, size - 1));
}

/** Action keys must not silently target item zero while above the container. */
export function ensureSelectionIndex(selected: number | null, viewportTopIndex: number, size: number): number | null {
	if (selected === null && viewportTopIndex < 0) {
		return null;
	}
	return nextSelectionIndex(selected, viewportTopIndex, 0, size);
}

const NATIVE_SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

export function isNativeScrollKey(key: string): boolean {
	return NATIVE_SCROLL_KEYS.has(key);
}
