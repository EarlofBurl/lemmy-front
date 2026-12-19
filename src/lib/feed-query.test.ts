import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
	const makePost = (id: number, read: boolean) => ({
		post: { id, published: '2026-01-01T00:00:00Z' },
		counts: { score: 0 },
		community: { id: 1, instance_id: 1 },
		read
	});
	const state = {
		api: 'piefed-alpha',
		posts: [makePost(1, true), makePost(2, false), makePost(3, true)],
		getPosts: vi.fn(),
		getPersonDetails: vi.fn()
	};
	const profile = {
		subscribe: (run: (value: unknown) => void) => {
			run({
				instance: 'piefed.example',
				client: { getPosts: state.getPosts, getPersonDetails: state.getPersonDetails },
				settings: {
					show_read_posts: false,
					default_sort_type: 'Hot',
					default_listing_type: 'All'
				}
			});
			return () => undefined;
		}
	};
	return { state, profile, makePost };
});

vi.mock('$lib/profiles/profiles', () => ({ profile: mocks.profile }));
vi.mock('$lib/piefed/software', () => ({
	getSoftwareProfile: () => ({ api: mocks.state.api })
}));

import { loadFeedData } from './feed-query';
import { postCommentFeedLoader } from './post-loader';

describe('loadFeedData backend-specific read filtering', () => {
	beforeEach(() => {
		mocks.state.api = 'piefed-alpha';
		mocks.state.getPosts.mockReset().mockImplementation(() => Promise.resolve({ posts: mocks.state.posts }));
		mocks.state.getPersonDetails
			.mockReset()
			.mockImplementation(() => Promise.resolve({ posts: mocks.state.posts, comments: [] }));
	});

	it('filters read posts locally in the personal PieFed home feed', async () => {
		const result = await loadFeedData({ type: 'Posts', listing: 'All', sort: 'Hot' });
		expect(result.postViews.map((post) => post.post.id)).toEqual([2]);
		expect(result.rawPostCount).toBe(3);
		expect(mocks.state.getPosts.mock.calls[0][0].show_read).toBeUndefined();
	});

	it('keeps read posts in PieFed community feeds', async () => {
		const result = await loadFeedData({ type: 'Posts', communityName: 'technology' });
		expect(result.postViews.map((post) => post.post.id)).toEqual([1, 2, 3]);
	});

	it('keeps read posts for PieFed includeRead background sync', async () => {
		const result = await loadFeedData({ type: 'Posts', includeRead: true });
		expect(result.postViews.map((post) => post.post.id)).toEqual([1, 2, 3]);
	});

	it('keeps read posts in PieFed user profiles', async () => {
		const result = await loadFeedData({ type: 'Overview', username: 'alice' });
		expect(result.postViews.map((post) => post.post.id)).toEqual([1, 2, 3]);
		expect(mocks.state.getPersonDetails).toHaveBeenCalledOnce();
	});

	it('leaves Lemmy filtering to the server show_read parameter', async () => {
		mocks.state.api = 'lemmy-v3';
		const result = await loadFeedData({ type: 'Posts' });
		expect(mocks.state.getPosts.mock.calls[0][0].show_read).toBe(false);
		// The local adapter does not duplicate the server-side filtering.
		expect(result.postViews.map((post) => post.post.id)).toEqual([1, 2, 3]);
	});
});

describe('hide-read pagination', () => {
	it('uses raw API pages for end-of-feed instead of the locally filtered length', async () => {
		mocks.state.api = 'piefed-alpha';
		const rawPages = [
			[mocks.makePost(1, true), mocks.makePost(2, true), mocks.makePost(3, true)],
			[mocks.makePost(4, true), mocks.makePost(5, false), mocks.makePost(6, true)],
			[]
		];
		mocks.state.getPosts.mockReset().mockImplementation(({ page }: { page: number }) => {
			return Promise.resolve({ posts: rawPages[page - 1] });
		});

		const received = [];
		for await (const page of postCommentFeedLoader({
			type: 'Posts',
			queryFn: (page) => loadFeedData({ type: 'Posts', page })
		})) {
			received.push(page);
		}

		expect(received).toHaveLength(3);
		expect(received[0].contentViews).toEqual([]);
		expect(received[0].endOfFeed).toBe(false);
		expect(received[1].contentViews.map((item) => item.id)).toEqual([5]);
		expect(received[1].endOfFeed).toBe(false);
		expect(received[2].endOfFeed).toBe(true);
		expect(mocks.state.getPosts.mock.calls.map(([query]) => query.page)).toEqual([1, 2, 3]);
	});
});
