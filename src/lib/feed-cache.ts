import { browser } from '$app/environment';
import type { ContentView } from './content-views';

/*
 * Client-side cache for feed contents and scroll positions, keyed by the
 * page URL (pathname + query). Lets the user return to a feed (from a post,
 * the settings, ...) and land exactly where they left off, like Reddit,
 * instead of the feed reloading from scratch and jumping to the top.
 */

interface FeedCacheEntry {
	items: ContentView[];
	endOfFeed: boolean;
	savedAt: number;
}

const FEED_CACHE_TTL_MS = 30 * 60 * 1000;
// in-memory only, so a full page reload starts fresh but SPA navigation
// (the common case when going "back" from a post) is instant
const feedCache = new Map<string, FeedCacheEntry>();

export function getCachedFeed(key: string): FeedCacheEntry | undefined {
	const entry = feedCache.get(key);
	if (!entry) {
		return undefined;
	}
	if (Date.now() - entry.savedAt > FEED_CACHE_TTL_MS || entry.items.length === 0) {
		feedCache.delete(key);
		return undefined;
	}
	return entry;
}

export function setCachedFeed(key: string, items: ContentView[], endOfFeed: boolean) {
	if (items.length === 0) {
		return;
	}
	feedCache.set(key, { items, endOfFeed, savedAt: Date.now() });
}

// feed pages load 50 items per page (see feed-query.ts), used to continue
// paging after the cached items when restoring a feed
export const FEED_PAGE_SIZE = 50;

export function cachedFeedStart(items: ContentView[]): { startPage: number; loadedIds: Set<number> } {
	return {
		startPage: Math.floor(items.length / FEED_PAGE_SIZE) + 1,
		loadedIds: new Set<number>(items.map((cv) => cv.id))
	};
}

// scroll position of the feed's scroll container, per URL, survives reloads
function scrollKey(url: URL): string {
	return url.pathname + url.search;
}

export function getSavedFeedScroll(url: URL): number | null {
	if (!browser) {
		return null;
	}
	const val = sessionStorage.getItem(`feed-scroll:${scrollKey(url)}`);
	return val === null ? null : Number(val);
}

export function saveFeedScroll(url: URL, top: number) {
	if (!browser) {
		return;
	}
	sessionStorage.setItem(`feed-scroll:${scrollKey(url)}`, String(Math.round(top)));
}
