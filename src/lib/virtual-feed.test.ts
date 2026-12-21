import { describe, expect, it, vi } from 'vitest';
import {
	averageFeedHeight,
	captureFeedAnchor,
	compensateScrollTop,
	ensureSelectionIndex,
	findFeedIndexAtHeight,
	getFeedAvailableHeight,
	isNativeScrollKey,
	nextSelectionIndex,
	normalizeSelectionIndex,
	remapFeedHeights,
	restoreFeedAnchor,
	sumFeedHeights
} from './virtual-feed';

describe('virtual feed keyed heights', () => {
	it('uses the average for sparse, unmeasured indices', () => {
		const heights = new Map([
			[0, 100],
			[2, 300]
		]);

		expect(averageFeedHeight(heights)).toBe(200);
		expect(sumFeedHeights(heights, 4)).toBe(800);
		expect(sumFeedHeights(heights, 4, 2)).toBe(300);
		expect(sumFeedHeights(heights, 4, 3, 1)).toBe(500);
		expect(findFeedIndexAtHeight(heights, 4, 150)).toBe(1);
		expect(findFeedIndexAtHeight(heights, 4, 300)).toBe(2);
		expect(findFeedIndexAtHeight(heights, 4, 10_000)).toBe(4);
	});

	it('remaps measured heights when an item is inserted', () => {
		const oldKeys = ['a', 'b', 'c'],
			newKeys = ['x', 'a', 'b', 'c'],
			heights = new Map([
				[0, 100],
				[1, 200],
				[2, 300]
			]),
			remapped = remapFeedHeights(oldKeys, newKeys, heights);

		expect([...remapped.entries()]).toEqual([
			[1, 100],
			[2, 200],
			[3, 300]
		]);
		expect(remapped.has(0)).toBe(false);
		expect(sumFeedHeights(remapped, newKeys.length)).toBe(800);
	});

	it('keeps the visible anchor stable when an item is inserted before it', () => {
		const oldKeys = ['a', 'b', 'c', 'd'],
			oldHeights = new Map([
				[0, 100],
				[1, 100],
				[2, 100],
				[3, 100]
			]),
			anchor = captureFeedAnchor(oldKeys, oldHeights, 250)!,
			newKeys = ['x', 'a', 'b', 'c', 'd'],
			newHeights = remapFeedHeights(oldKeys, newKeys, oldHeights),
			restored = restoreFeedAnchor(newKeys, newHeights, anchor);

		expect(anchor).toEqual({ key: 'c', index: 2, offset: 50 });
		expect(restored).toEqual({ index: 3, top: 350 });
	});

	it('keeps the visible anchor stable when an item is removed before it', () => {
		const oldKeys = ['a', 'b', 'c', 'd'],
			oldHeights = new Map([
				[0, 100],
				[1, 100],
				[2, 100],
				[3, 100]
			]),
			anchor = captureFeedAnchor(oldKeys, oldHeights, 250)!,
			newKeys = ['a', 'c', 'd'],
			newHeights = remapFeedHeights(oldKeys, newKeys, oldHeights),
			restored = restoreFeedAnchor(newKeys, newHeights, anchor);

		expect(restored).toEqual({ index: 1, top: 150 });
	});

	it('uses the former position when the anchor itself is removed', () => {
		const oldKeys = ['a', 'b', 'c', 'd'],
			oldHeights = new Map([
				[0, 100],
				[1, 100],
				[2, 100],
				[3, 100]
			]),
			anchor = captureFeedAnchor(oldKeys, oldHeights, 150)!,
			newKeys = ['a', 'c', 'd'],
			newHeights = remapFeedHeights(oldKeys, newKeys, oldHeights),
			restored = restoreFeedAnchor(newKeys, newHeights, anchor);

		expect(anchor.key).toBe('b');
		expect(restored).toEqual({ index: 1, top: 150 });
	});

	it('follows the anchor through an arbitrary reorder', () => {
		const oldKeys = ['a', 'b', 'c'],
			oldHeights = new Map([
				[0, 100],
				[1, 200],
				[2, 300]
			]),
			anchor = captureFeedAnchor(oldKeys, oldHeights, 150)!,
			newKeys = ['c', 'a', 'b'],
			newHeights = remapFeedHeights(oldKeys, newKeys, oldHeights),
			restored = restoreFeedAnchor(newKeys, newHeights, anchor);

		expect(anchor).toEqual({ key: 'b', index: 1, offset: 50 });
		expect([...newHeights.entries()]).toEqual([
			[0, 300],
			[1, 100],
			[2, 200]
		]);
		expect(restored).toEqual({ index: 2, top: 450 });
	});

	it('does not iterate every missing index or compute unused averages', () => {
		class CountingHeights extends Map<number, number> {
			gets = 0;
			valueReads = 0;

			override get(key: number): number | undefined {
				this.gets++;
				return super.get(key);
			}

			override values(): ReturnType<Map<number, number>['values']> {
				this.valueReads++;
				return super.values();
			}
		}

		const sparse = new CountingHeights([
			[0, 100],
			[999_999, 300]
		]);
		expect(sumFeedHeights(sparse, 1_000_000)).toBe(200_000_000);
		expect(sparse.gets).toBe(0);
		expect(sparse.valueReads).toBe(1);

		const measured = new CountingHeights([
			[0, 100],
			[1, 200],
			[2, 300]
		]);
		expect(sumFeedHeights(measured, 3, 2)).toBe(300);
		expect(findFeedIndexAtHeight(measured, 3, 50)).toBe(0);
		expect(measured.valueReads).toBe(0);
	});

	it('handles empty feeds and feeds without measurements', () => {
		expect(captureFeedAnchor([], new Map(), 100)).toBeUndefined();
		expect(restoreFeedAnchor([], new Map(), { key: 'a', index: 0, offset: 20 })).toEqual({
			index: 0,
			top: 0
		});
		expect(sumFeedHeights(new Map(), 3)).toBe(300);
	});
});

describe('keyboard selection', () => {
	it('moves relative to the first visible item, including before the measured viewport', () => {
		expect(nextSelectionIndex(null, -1, 0, 5)).toBe(0);
		expect(nextSelectionIndex(null, -1, 1, 5)).toBe(0);
		expect(nextSelectionIndex(null, 3, 1, 5)).toBe(4);
		expect(nextSelectionIndex(null, 3, -1, 5)).toBe(2);
	});

	it('clamps at both boundaries and handles empty content', () => {
		expect(nextSelectionIndex(0, 0, -1, 5)).toBe(0);
		expect(nextSelectionIndex(4, 4, 1, 5)).toBe(4);
		expect(nextSelectionIndex(null, -1, 1, 0)).toBeNull();
		expect(normalizeSelectionIndex(4, 0)).toBeNull();
		expect(normalizeSelectionIndex(null, 5)).toBeNull();
	});

	it('clamps an existing selection when content shrinks', () => {
		expect(normalizeSelectionIndex(8, 3)).toBe(2);
		expect(normalizeSelectionIndex(-2, 3)).toBe(0);
		expect(normalizeSelectionIndex(1, 3)).toBe(1);
	});

	it('does not ensure an invisible action target above the container', () => {
		expect(ensureSelectionIndex(null, -1, 5)).toBeNull();
		expect(ensureSelectionIndex(null, 0, 5)).toBe(0);
		expect(ensureSelectionIndex(2, -1, 5)).toBe(2);
		expect(ensureSelectionIndex(null, 0, 0)).toBeNull();
	});

	it('identifies keys that natively scroll the focused container', () => {
		for (const key of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']) {
			expect(isNativeScrollKey(key)).toBe(true);
		}
		expect(isNativeScrollKey('Enter')).toBe(false);
		expect(isNativeScrollKey('j')).toBe(false);
	});
});

describe('scroll compensation', () => {
	it('uses the supplied setter for positive and negative adjustments', () => {
		const setTop = vi.fn();

		compensateScrollTop(40, () => 100, setTop);
		expect(setTop).toHaveBeenLastCalledWith(140);
		compensateScrollTop(-30, () => 100, setTop);
		expect(setTop).toHaveBeenLastCalledWith(70);
		expect(setTop).toHaveBeenCalledTimes(2);
	});
});

describe('feed available height', () => {
	it('uses the inner scroll container instead of the window height', () => {
		expect(getFeedAvailableHeight({ clientHeight: 420 }, 900, 850)).toBe(420);
	});

	it('uses the visual viewport or window for page-level feeds', () => {
		expect(getFeedAvailableHeight(null, 900, 850)).toBe(850);
		expect(getFeedAvailableHeight(null, 900)).toBe(900);
	});

	it('falls back when an inner container has no measurable height', () => {
		expect(getFeedAvailableHeight({ clientHeight: 0 }, 900, 850)).toBe(850);
		expect(getFeedAvailableHeight({ clientHeight: 0 }, 900)).toBe(900);
	});
});
