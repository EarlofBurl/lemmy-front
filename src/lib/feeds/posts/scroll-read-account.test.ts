import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import type { LemmyHttp } from 'lemmy-js-client';
import type { ContentView } from '$lib/content-views';

const mocks = vi.hoisted(() => ({
	value: undefined as unknown,
	profilesValue: [] as unknown,
	subscribers: new Set<(value: unknown) => void>(),
	loadFeedData: vi.fn()
}));

vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/profiles/profiles', () => ({
	profile: {
		subscribe(run: (value: unknown) => void) {
			mocks.subscribers.add(run);
			run(mocks.value);
			return () => mocks.subscribers.delete(run);
		}
	},
	profiles: {
		subscribe(run: (value: unknown) => void) {
			run(mocks.profilesValue);
			return () => undefined;
		}
	}
}));
vi.mock('$lib/feed-query', () => ({ loadFeedData: mocks.loadFeedData }));

import { isPostRead, postReadState, setPostRead, syncReadStatesForCachedFeed } from './scroll-read';

function mockClient(): LemmyHttp {
	return { markPostAsRead: vi.fn().mockResolvedValue({}) } as unknown as LemmyHttp;
}

interface MockProfileValue {
	id: string;
	instance: string;
	username: string;
	client: LemmyHttp;
	loggedIn: boolean;
	jwt: string;
}

function profileKey(instance: string, username: string): string {
	return `${instance}:${username}`;
}

function setProfile(instance: string, username: string, client: LemmyHttp): void {
	const value: MockProfileValue = {
		id: `${username}@${instance}`,
		instance,
		username,
		client,
		loggedIn: true,
		jwt: 'jwt'
	};
	mocks.value = value;
	mocks.profilesValue = [
		...(mocks.profilesValue as MockProfileValue[]).filter(
			(p) => profileKey(p.instance, p.username) !== profileKey(instance, username)
		),
		value
	];
	for (const subscriber of [...mocks.subscribers]) {
		subscriber(value);
	}
}

function removeAccount(instance: string, username: string): void {
	mocks.profilesValue = (mocks.profilesValue as MockProfileValue[]).filter(
		(p) => profileKey(p.instance, p.username) !== profileKey(instance, username)
	);
}

function postItem(postId: number): ContentView[] {
	return [{ type: 'post', view: { post: { id: postId } } }] as unknown as ContentView[];
}

function feedResponse(postId: number, read: boolean) {
	return {
		postViews: [{ post: { id: postId }, read }],
		commentViews: [],
		rawPostCount: 1,
		rawCommentCount: 0,
		query: { type: 'Posts', sort: 'Hot', listing: 'All' }
	};
}

async function flushPromises(): Promise<void> {
	await Promise.resolve();
	await Promise.resolve();
	await Promise.resolve();
}

beforeEach(() => {
	vi.useFakeTimers();
	mocks.loadFeedData.mockReset();
	mocks.value = undefined;
	mocks.profilesValue = [];
	postReadState.set(new Map());
});

afterEach(() => {
	vi.clearAllTimers();
	vi.useRealTimers();
	mocks.subscribers.clear();
});

describe('account-scoped read state', () => {
	it('keeps overlays separate and flushes with the originating account client', async () => {
		const aliceClient = mockClient(),
			bobClient = mockClient();
		setProfile('lemmy.world', 'alice', aliceClient);
		setPostRead(42, true);
		expect(isPostRead(42, false)).toBe(true);
		expect([...get(postReadState).keys()]).toEqual(['lemmy.world:alice:42']);

		setProfile('lemmy.world', 'bob', bobClient);
		expect(isPostRead(42, false)).toBe(false);
		await vi.advanceTimersByTimeAsync(2000);

		expect(aliceClient.markPostAsRead).toHaveBeenCalledWith({ post_ids: [42], read: true });
		expect(bobClient.markPostAsRead).not.toHaveBeenCalled();

		setProfile('lemmy.world', 'alice', aliceClient);
		expect(isPostRead(42, false)).toBe(true);
		setProfile('lemmy.world', 'bob', bobClient);
		expect(isPostRead(42, false)).toBe(false);
	});

	it('ignores read interactions from a stale committed feed', async () => {
		const aliceClient = mockClient(),
			bobClient = mockClient();
		setProfile('lemmy.world', 'alice', aliceClient);
		const aliceId = (mocks.value as MockProfileValue).id;

		setProfile('lemmy.world', 'bob', bobClient);
		setPostRead(42, true, aliceId);
		expect(get(postReadState).size).toBe(0);
		await vi.advanceTimersByTimeAsync(2000);
		expect(aliceClient.markPostAsRead).not.toHaveBeenCalled();
		expect(bobClient.markPostAsRead).not.toHaveBeenCalled();

		setProfile('lemmy.world', 'alice', aliceClient);
		setPostRead(42, true, aliceId);
		expect(isPostRead(42, false)).toBe(true);
		await vi.advanceTimersByTimeAsync(2000);
		expect(aliceClient.markPostAsRead).toHaveBeenCalledWith({ post_ids: [42], read: true });
		expect(bobClient.markPostAsRead).not.toHaveBeenCalled();
	});

	it('separates equal post IDs on different instances', async () => {
		const firstClient = mockClient(),
			secondClient = mockClient();
		setProfile('one.example', 'alice', firstClient);
		setPostRead(7, true);
		setProfile('two.example', 'alice', secondClient);
		expect(isPostRead(7, false)).toBe(false);
		setPostRead(7, false);
		expect(isPostRead(7, true)).toBe(false);

		await vi.advanceTimersByTimeAsync(2000);
		expect(firstClient.markPostAsRead).toHaveBeenCalledWith({ post_ids: [7], read: true });
		expect(secondClient.markPostAsRead).toHaveBeenCalledWith({ post_ids: [7], read: false });
		expect([...get(postReadState).keys()].sort()).toEqual(['one.example:alice:7', 'two.example:alice:7']);
	});

	it('does not flush a removed account in the background', async () => {
		const client = mockClient();
		setProfile('lemmy.world', 'alice', client);
		setPostRead(42, true);
		removeAccount('lemmy.world', 'alice');

		await vi.advanceTimersByTimeAsync(2000);
		expect(client.markPostAsRead).not.toHaveBeenCalled();
	});

	it('discards a stale sync response and allows the new account to sync independently', async () => {
		const aliceClient = mockClient(),
			bobClient = mockClient();
		let resolveFeed!: (value: ReturnType<typeof feedResponse>) => void;
		mocks.loadFeedData.mockReturnValue(
			new Promise((resolve) => {
				resolveFeed = resolve;
			})
		);
		setProfile('sync.example', 'alice', aliceClient);
		syncReadStatesForCachedFeed({ type: 'Posts' }, postItem(42));
		expect(mocks.loadFeedData).toHaveBeenCalledTimes(1);

		setProfile('sync.example', 'bob', bobClient);
		resolveFeed(feedResponse(42, true));
		await flushPromises();
		expect(isPostRead(42, false)).toBe(false);
		expect(mocks.loadFeedData).toHaveBeenCalledTimes(1);

		setProfile('sync.example', 'alice', aliceClient);
		expect(isPostRead(42, false)).toBe(false);
		setProfile('sync.example', 'bob', bobClient);
		mocks.loadFeedData.mockResolvedValue(feedResponse(42, true));
		syncReadStatesForCachedFeed({ type: 'Posts' }, postItem(42));
		await flushPromises();
		expect(isPostRead(42, false)).toBe(true);
		expect([...get(postReadState).keys()]).toEqual(['sync.example:bob:42']);
	});

	it('keeps a pending local toggle ahead of a server sync for the same account', async () => {
		const client = mockClient();
		setProfile('pending.example', 'alice', client);
		setPostRead(42, false);
		mocks.loadFeedData.mockResolvedValue(feedResponse(42, true));
		syncReadStatesForCachedFeed({ type: 'Posts' }, postItem(42));
		await flushPromises();

		expect(isPostRead(42, true)).toBe(false);
		await vi.advanceTimersByTimeAsync(2000);
		expect(client.markPostAsRead).toHaveBeenCalledWith({ post_ids: [42], read: false });
	});
});

describe('read-state overlay update costs', () => {
	it('notifies subscribers on every mark while keeping the same map instance (no copy)', async () => {
		const client = mockClient();
		setProfile('lemmy.world', 'alice', client);

		const mapBefore = get(postReadState);
		const seen: Map<string, boolean>[] = [];
		const unsubscribe = postReadState.subscribe((m) => seen.push(m));
		expect(seen.length).toBe(1); // subscribe reports the current value once

		setPostRead(1, true);
		setPostRead(2, true);
		setPostRead(3, false);

		// exactly one notification per mark, all carrying the same map instance:
		// marks mutate the overlay in place instead of copying it
		expect(seen.length).toBe(4);
		expect(seen.every((m) => m === mapBefore)).toBe(true);
		expect(get(postReadState)).toBe(mapBefore);
		expect([...mapBefore.keys()].sort()).toEqual(['lemmy.world:alice:1', 'lemmy.world:alice:2', 'lemmy.world:alice:3']);
		expect(mapBefore.get('lemmy.world:alice:3')).toBe(false);

		unsubscribe();
		setPostRead(4, true);
		expect(seen.length).toBe(4); // no notifications after unsubscribe
		await vi.advanceTimersByTimeAsync(2000);
	});

	it('handles many marks without copying the map and flushes them in batches', async () => {
		const markPostAsRead = vi.fn().mockResolvedValue({});
		const client = { markPostAsRead } as unknown as LemmyHttp;
		setProfile('lemmy.world', 'alice', client);

		const mapBefore = get(postReadState);
		let notifications = 0;
		const unsubscribe = postReadState.subscribe(() => notifications++);

		const count = 120;
		for (let postId = 1; postId <= count; postId++) {
			setPostRead(postId, true);
		}

		// the overlay was mutated in place, never rebuilt
		expect(get(postReadState)).toBe(mapBefore);
		expect(mapBefore.size).toBe(count);
		// initial subscribe call + exactly one notification per mark
		expect(notifications).toBe(count + 1);

		await vi.advanceTimersByTimeAsync(2000);
		const calls = markPostAsRead.mock.calls.map(([arg]) => arg as { post_ids: number[]; read: boolean });
		const flushedIds = calls.flatMap((arg) => arg.post_ids).sort((a, b) => a - b);
		expect(flushedIds).toEqual(Array.from({ length: count }, (_, i) => i + 1));
		// batched at the flush batch size of 50: 50 + 50 + 20
		expect(calls.map((arg) => arg.post_ids.length)).toEqual([50, 50, 20]);
		expect(calls.every((arg) => arg.read === true)).toBe(true);
		unsubscribe();
	});
});

describe('account isolation with in-place overlay updates', () => {
	it('keeps scopes isolated on the shared map instance across account switches', async () => {
		const aliceClient = mockClient(),
			bobClient = mockClient();
		setProfile('lemmy.world', 'alice', aliceClient);
		const mapRef = get(postReadState);
		setPostRead(42, true);

		setProfile('lemmy.world', 'bob', bobClient);
		setPostRead(42, false);
		setPostRead(7, true);

		// same shared map instance, but keys remain account-scoped
		expect(get(postReadState)).toBe(mapRef);
		expect([...mapRef.keys()].sort()).toEqual(['lemmy.world:alice:42', 'lemmy.world:bob:42', 'lemmy.world:bob:7']);

		setProfile('lemmy.world', 'alice', aliceClient);
		expect(isPostRead(42, false)).toBe(true);
		expect(isPostRead(7, true)).toBe(true); // fallback, no entry for alice

		setProfile('lemmy.world', 'bob', bobClient);
		expect(isPostRead(42, true)).toBe(false); // explicit unread wins over the fallback
		expect(isPostRead(7, false)).toBe(true);

		await vi.advanceTimersByTimeAsync(2000);
		expect(aliceClient.markPostAsRead).toHaveBeenCalledTimes(1);
		expect(aliceClient.markPostAsRead).toHaveBeenCalledWith({ post_ids: [42], read: true });
		expect(bobClient.markPostAsRead).toHaveBeenCalledWith({ post_ids: [42], read: false });
		expect(bobClient.markPostAsRead).toHaveBeenCalledWith({ post_ids: [7], read: true });
	});

	it('subscribers see account-scoped state after account switches with a stable map reference', async () => {
		const aliceClient = mockClient(),
			bobClient = mockClient();
		const seen: Map<string, boolean>[] = [];
		const unsubscribe = postReadState.subscribe((m) => seen.push(m));

		setProfile('lemmy.world', 'alice', aliceClient);
		setPostRead(42, true);
		setProfile('lemmy.world', 'bob', bobClient);
		expect(isPostRead(42, false)).toBe(false);
		setPostRead(42, true);

		// every notification carried the same map; the latest holds both scopes
		expect(seen.length).toBe(3);
		expect(seen.every((m) => m === seen[0])).toBe(true);
		const latest = seen[seen.length - 1];
		expect(latest.get('lemmy.world:alice:42')).toBe(true);
		expect(latest.get('lemmy.world:bob:42')).toBe(true);
		unsubscribe();

		await vi.advanceTimersByTimeAsync(2000);
		expect(aliceClient.markPostAsRead).toHaveBeenCalledWith({ post_ids: [42], read: true });
		expect(bobClient.markPostAsRead).toHaveBeenCalledWith({ post_ids: [42], read: true });
	});
});
