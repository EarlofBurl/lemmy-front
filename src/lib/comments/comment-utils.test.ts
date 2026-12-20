import type { CommentView } from 'lemmy-js-client';
import { describe, expect, it } from 'vitest';
import { getReplyCommentIds, isCommentPathCollapsed } from './comment-utils';

const comment = (id: number, path: string) => ({ comment: { id, path } }) as unknown as CommentView;

describe('isCommentPathCollapsed', () => {
	it('matches complete path segments instead of numeric substrings', () => {
		expect(isCommentPathCollapsed('0.1000', new Set([100]))).toBe(false);
		expect(isCommentPathCollapsed('0.1000.100.200', new Set([100]))).toBe(true);
		expect(isCommentPathCollapsed('0.1000', new Set([1000]))).toBe(true);
	});

	it('does not collapse anything with an empty collapsed set', () => {
		expect(isCommentPathCollapsed('0.1.2', new Set<number>())).toBe(false);
	});
});

describe('getReplyCommentIds', () => {
	it('returns every loaded reply but no top-level comment on a full post', () => {
		const views = [comment(1, '0.1'), comment(2, '0.1.2'), comment(10, '0.10'), comment(11, '0.10.11')];
		expect(getReplyCommentIds(views, null)).toEqual([2, 11]);
	});

	it('returns only descendants when viewing a single comment thread', () => {
		const views = [
			comment(1, '0.1'),
			comment(2, '0.1.2'),
			comment(3, '0.1.2.3'),
			comment(4, '0.1.2.3.4'),
			comment(5, '0.1.5')
		];
		expect(getReplyCommentIds(views, 2)).toEqual([3, 4]);
	});

	it('matches complete path segments instead of numeric substrings', () => {
		const views = [comment(1, '0.1'), comment(2, '0.1.2'), comment(10, '0.10'), comment(11, '0.10.11')];
		expect(getReplyCommentIds(views, 1)).toEqual([2]);
	});

	it('returns no replies when the thread root is not loaded', () => {
		expect(getReplyCommentIds([comment(2, '0.1.2')], 99)).toEqual([]);
	});
});
