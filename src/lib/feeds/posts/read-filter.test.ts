import { describe, expect, it } from 'vitest';
import { applyFeedOnlyReadFilter, showReadPostsForProfile } from './read-filter';

const posts = [
	{ id: 1, read: true },
	{ id: 2, read: false },
	{ id: 3, read: true }
];

describe('applyFeedOnlyReadFilter', () => {
	it('filters read posts locally only when PieFed hide-read is active', () => {
		expect(applyFeedOnlyReadFilter(posts, 'piefed-alpha', false).map((post) => post.id)).toEqual([2]);
	});

	it('keeps all posts for includeRead/community/profile queries with showRead=true', () => {
		expect(applyFeedOnlyReadFilter(posts, 'piefed-alpha', true)).toEqual(posts);
	});

	it('leaves Lemmy filtering to the existing server-side show_read parameter', () => {
		expect(applyFeedOnlyReadFilter(posts, 'lemmy-v3', false)).toEqual(posts);
		expect(applyFeedOnlyReadFilter(posts, 'lemmy-v4', false)).toEqual(posts);
	});

	it('does not mutate the source array', () => {
		const result = applyFeedOnlyReadFilter(posts, 'piefed-alpha', false);
		expect(result).not.toBe(posts);
		expect(posts).toHaveLength(3);
	});

	it('preserves the local PieFed choice but uses the Lemmy server value', () => {
		expect(showReadPostsForProfile('piefed-alpha', false, true)).toBe(false);
		expect(showReadPostsForProfile('piefed-alpha', true, false)).toBe(true);
		expect(showReadPostsForProfile('lemmy-v3', false, true)).toBe(true);
	});
});
