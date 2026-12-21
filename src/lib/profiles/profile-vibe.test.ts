import { describe, expect, it } from 'vitest';
import type { CommentView, PostView } from 'lemmy-js-client';
import type { ContentView, ContentViewComment, ContentViewPost } from '$lib/content-views';
import { aggregateVibeCommunities, filterProfileComments, filterProfilePosts, sumVibeScores } from './profile-vibe';

function fakePost(id: number, communityId: number, score: number): ContentViewPost {
	return {
		type: 'post',
		id,
		score,
		published: '',
		communityId,
		instanceId: 1,
		view: { post: { id }, community: { id: communityId, name: `community-${communityId}` } } as unknown as PostView
	};
}

function fakeComment(id: number, communityId: number, score: number): ContentViewComment {
	return {
		type: 'comment',
		id,
		score,
		published: '',
		communityId,
		instanceId: 1,
		view: {
			comment: { id },
			community: { id: communityId, name: `community-${communityId}` }
		} as unknown as CommentView
	};
}

describe('filterProfilePosts/filterProfileComments', () => {
	it('splits content views by type', () => {
		const items: ContentView[] = [fakePost(1, 1, 5), fakeComment(2, 1, 3), fakePost(3, 2, 1)];
		expect(filterProfilePosts(items).map((cv) => cv.id)).toEqual([1, 3]);
		expect(filterProfileComments(items).map((cv) => cv.id)).toEqual([2]);
	});

	it('returns empty arrays for empty input', () => {
		expect(filterProfilePosts([])).toEqual([]);
		expect(filterProfileComments([])).toEqual([]);
	});
});

describe('sumVibeScores', () => {
	it('sums the scores', () => {
		expect(sumVibeScores([fakePost(1, 1, 5), fakePost(2, 1, -2), fakeComment(3, 2, 4)])).toBe(7);
	});

	it('returns 0 for empty input', () => {
		expect(sumVibeScores([])).toBe(0);
	});
});

describe('aggregateVibeCommunities', () => {
	it('returns an empty list for empty input', () => {
		expect(aggregateVibeCommunities([], [])).toEqual([]);
	});

	it('groups posts and comments by community and sorts by score descending', () => {
		const posts = [fakePost(1, 1, 10), fakePost(2, 2, 4)];
		const comments = [fakeComment(3, 1, 5), fakeComment(4, 2, 6), fakeComment(5, 3, 1)];
		const result = aggregateVibeCommunities(posts, comments);

		expect(result.map((entry) => entry.community.id)).toEqual([1, 2, 3]);
		expect(result.find((entry) => entry.community.id === 1)?.score).toBe(15);
		expect(result.find((entry) => entry.community.id === 2)?.score).toBe(10);
		expect(result.find((entry) => entry.community.id === 3)?.score).toBe(1);
		expect(result.reduce((total, entry) => total + entry.score, 0)).toBe(sumVibeScores([...posts, ...comments]));
	});

	it('includes the first item score even when it is zero or negative', () => {
		expect(aggregateVibeCommunities([fakePost(1, 7, -4)], [fakeComment(2, 7, 2)])[0].score).toBe(-2);
		expect(aggregateVibeCommunities([fakePost(1, 8, 0)], [])[0].score).toBe(0);
	});

	it('keeps the community of the first item seen per community', () => {
		const result = aggregateVibeCommunities([fakePost(1, 7, 3)], []);
		expect(result).toHaveLength(1);
		expect(result[0].community.name).toBe('community-7');
		expect(result[0].score).toBe(3);
	});
});
