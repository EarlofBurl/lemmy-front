import { describe, expect, it } from 'vitest';
import type { CommentView, PostView } from 'lemmy-js-client';
import type { ApiFeedLoad } from './feed-query';
import { postCommentFeedLoader, userFeedLoader } from './post-loader';

function comment(id: number, postId: number): CommentView {
	return {
		comment: { id, published: '2026-01-01T00:00:00Z' },
		post: { id: postId },
		counts: { score: 0 },
		community: { id: 1, instance_id: 1 }
	} as unknown as CommentView;
}

function page(commentViews: CommentView[]): ApiFeedLoad {
	return {
		postViews: [],
		commentViews,
		rawPostCount: 0,
		rawCommentCount: commentViews.length,
		query: { type: 'Comments', sort: 'New', listing: 'All' }
	};
}

function post(id: number): PostView {
	return {
		post: { id, published: '2026-01-01T00:00:00Z' },
		counts: { score: 0 },
		community: { id: 1, instance_id: 1 }
	} as unknown as PostView;
}

function mixedPage(postViews: PostView[], commentViews: CommentView[]): ApiFeedLoad {
	return {
		postViews,
		commentViews,
		rawPostCount: postViews.length,
		rawCommentCount: commentViews.length,
		query: { type: 'Overview', sort: 'New', listing: 'All' }
	};
}

describe('postCommentFeedLoader comment deduplication', () => {
	it('deduplicates shifting pages by comment ID', async () => {
		const pages = [
			page([comment(1, 101), comment(2, 102), comment(3, 103)]),
			page([comment(3, 103), comment(4, 104), comment(5, 105)]),
			page([])
		];
		const loader = postCommentFeedLoader({
			type: 'Comments',
			queryFn: async (pageNumber) => pages[pageNumber - 1]
		});

		const first = await loader.next();
		const second = await loader.next();

		expect(first.value.contentViews.map((item) => item.id)).toEqual([1, 2, 3]);
		expect(second.value.contentViews.map((item) => item.id)).toEqual([4, 5]);
	});

	it('does not confuse a post ID with a later comment ID', async () => {
		const pages = [page([comment(1, 100)]), page([comment(100, 999)]), page([])];
		const loader = postCommentFeedLoader({
			type: 'Comments',
			queryFn: async (pageNumber) => pages[pageNumber - 1]
		});

		await loader.next();
		const second = await loader.next();

		expect(second.value.contentViews.map((item) => item.id)).toEqual([100]);
	});

	it('returns the same content-view shape when the generator finishes', async () => {
		const loader = postCommentFeedLoader({
			type: 'Comments',
			queryFn: async () => page([])
		});

		await loader.next();
		const finished = await loader.next();

		expect(finished.done).toBe(true);
		expect(finished.value).toEqual({ contentViews: [], error: false, endOfFeed: true });
	});
});

describe('userFeedLoader deduplication', () => {
	it('keeps post and comment ID namespaces independent across pages', async () => {
		const pages = [mixedPage([post(1)], [comment(3, 103)]), mixedPage([post(3)], [comment(1, 101)]), mixedPage([], [])];
		const loader = userFeedLoader({
			type: 'Overview',
			sort: 'New',
			queryFn: async (pageNumber) => pages[pageNumber - 1]
		});

		await loader.next();
		const second = await loader.next();

		expect(second.value.contentViews.map((item) => `${item.type}:${item.id}`).sort()).toEqual(['comment:1', 'post:3']);
	});
});
