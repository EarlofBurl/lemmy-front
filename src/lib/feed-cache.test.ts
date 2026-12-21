import { describe, expect, it } from 'vitest';
import type { ContentView } from './content-views';
import {
	clearFeedCache,
	cachedFeedStart,
	feedCacheKey,
	feedScrollKey,
	getCachedFeed,
	isFeedRequestCurrent,
	setCachedFeed,
	type FeedRequestCursor
} from './feed-cache';

const cursor = (overrides: Partial<FeedRequestCursor> = {}): FeedRequestCursor => ({
	generation: 1,
	cacheKey: feedCacheKey('profile:alice@lemmy.world', '/lemmy.world'),
	profileId: 'profile:alice@lemmy.world',
	query: '',
	...overrides
});

describe('profile-scoped feed cache keys', () => {
	it('separates accounts and instances even when the URL is identical', () => {
		const url = '/lemmy.world?listing=Subscribed';
		expect(feedCacheKey('profile:alice@lemmy.world', url)).not.toBe(feedCacheKey('profile:bob@lemmy.world', url));
		expect(feedCacheKey('profile:alice@lemmy.world', url)).not.toBe(feedCacheKey('profile:alice@other.example', url));
		expect(feedCacheKey('profile:alice@lemmy.world', url)).toBe(feedCacheKey('profile:alice@lemmy.world', url));
	});

	it('stores and restores entries only within their own profile key', () => {
		const url = '/lemmy.world';
		const aliceKey = feedCacheKey('profile:alice@lemmy.world', url);
		const bobKey = feedCacheKey('profile:bob@lemmy.world', url);
		const aliceItem = { id: 1 } as ContentView;
		const bobItem = { id: 2 } as ContentView;

		setCachedFeed(aliceKey, [aliceItem], false);
		setCachedFeed(bobKey, [bobItem], true);

		expect(getCachedFeed(aliceKey)?.items).toEqual([aliceItem]);
		expect(getCachedFeed(bobKey)?.items).toEqual([bobItem]);
		expect(getCachedFeed(feedCacheKey('profile:charlie@lemmy.world', url))).toBeUndefined();
	});

	it('scopes scroll positions by profile and URL', () => {
		const url = new URL('https://lemmy.world/lemmy.world?sort=Hot');
		expect(feedScrollKey(url, 'profile:alice@lemmy.world')).not.toBe(feedScrollKey(url, 'profile:bob@lemmy.world'));
		expect(feedScrollKey(url, 'profile:alice@lemmy.world')).not.toBe(
			feedScrollKey(new URL('https://lemmy.world/lemmy.world?sort=New'), 'profile:alice@lemmy.world')
		);
	});
});

describe('feed request currency', () => {
	it('accepts only the identical generation, cache key, profile and query', () => {
		const current = cursor();
		expect(isFeedRequestCurrent(current, current, current.profileId)).toBe(true);
	});

	it('rejects a response after the active profile changes', () => {
		const current = cursor();
		expect(isFeedRequestCurrent(current, current, 'profile:bob@lemmy.world')).toBe(false);
	});

	it('rejects stale generations, cache keys and queries', () => {
		const current = cursor();
		expect(isFeedRequestCurrent(cursor({ generation: 0 }), current, current.profileId)).toBe(false);
		expect(isFeedRequestCurrent(cursor({ cacheKey: 'old' }), current, current.profileId)).toBe(false);
		expect(isFeedRequestCurrent(cursor({ query: '?sort=New' }), current, current.profileId)).toBe(false);
		expect(isFeedRequestCurrent(cursor({ profileId: 'profile:bob@lemmy.world' }), current, current.profileId)).toBe(
			false
		);
	});
});

describe('feed cache invalidation', () => {
	it('forces subsequent restorations to miss every cached feed', () => {
		const firstKey = feedCacheKey('profile:alice@lemmy.world', '/lemmy.world');
		const secondKey = feedCacheKey('profile:bob@lemmy.world', '/lemmy.world');
		setCachedFeed(firstKey, [{ id: 1 } as ContentView], false);
		setCachedFeed(secondKey, [{ id: 2 } as ContentView], false);

		clearFeedCache();

		expect(getCachedFeed(firstKey)).toBeUndefined();
		expect(getCachedFeed(secondKey)).toBeUndefined();
	});
});

describe('cached feed item keys', () => {
	it('does not collapse a post and comment that share a numeric ID', () => {
		const items = [
			{ type: 'post', id: 1 },
			{ type: 'comment', id: 1 }
		] as ContentView[];

		expect(cachedFeedStart(items).loadedIds).toEqual(new Set(['post:1', 'comment:1']));
	});
});
