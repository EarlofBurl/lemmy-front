import { browser } from '$app/environment';
import type { ContentView } from './content-views';
import { feedItemKey } from './feed-item-key';

/*
 * Client-side cache for feed contents and scroll positions, keyed by the
 * active profile and page URL (pathname + query). Lets the user return to a
 * feed without restoring another account's contents or scroll position.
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

export function feedCacheKey(profileId: string, pageBaseUrl: string): string {
	return `${encodeURIComponent(profileId)}:${pageBaseUrl}`;
}

export interface FeedRequestCursor {
	generation: number;
	cacheKey: string;
	profileId: string;
	query: string;
}

/** A late response may only update the exact profile/feed/request that started it. */
export function isFeedRequestCurrent(
	cursor: FeedRequestCursor,
	current: FeedRequestCursor,
	activeProfileId: string
): boolean {
	return (
		cursor.generation === current.generation &&
		cursor.cacheKey === current.cacheKey &&
		cursor.profileId === current.profileId &&
		cursor.query === current.query &&
		cursor.profileId === activeProfileId
	);
}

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

/** Force the next feed restoration to fetch fresh data instead of using the timeline cache. */
export function clearFeedCache() {
	feedCache.clear();
}

// feed pages load 50 items per page (see feed-query.ts), used to continue
// paging after the cached items when restoring a feed
export const FEED_PAGE_SIZE = 50;

export function cachedFeedStart(items: ContentView[]): { startPage: number; loadedIds: Set<string> } {
	return {
		startPage: Math.floor(items.length / FEED_PAGE_SIZE) + 1,
		loadedIds: new Set<string>(items.map((cv) => feedItemKey(cv.type, cv.id)))
	};
}

// scroll position of the feed's scroll container, per profile and URL
export function feedScrollKey(url: URL, profileId: string): string {
	return `feed-scroll:${feedCacheKey(profileId, url.pathname + url.search)}`;
}

export function getSavedFeedScroll(url: URL, profileId: string): number | null {
	if (!browser) {
		return null;
	}
	const val = sessionStorage.getItem(feedScrollKey(url, profileId));
	return val === null ? null : Number(val);
}

export function saveFeedScroll(url: URL, top: number, profileId: string) {
	if (!browser) {
		return;
	}
	sessionStorage.setItem(feedScrollKey(url, profileId), String(Math.round(top)));
}
