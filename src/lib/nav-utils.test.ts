import type { CommentView } from 'lemmy-js-client';
import { getCommentContextId, getPostPath, shouldHandleCommentsScroll } from './nav-utils';
import { it, describe, expect } from 'vitest';

const path = (p: string) => {
	return getCommentContextId({ comment: { path: p } } as unknown as CommentView);
};

describe('comment context', () => {
	it('should be correct', () => {
		expect(path('0.1')).toBe(1);
		expect(path('0.1.2')).toBe(1);
		expect(path('0.1.2.3')).toBe(2);
		expect(path('0.1.2.3.4')).toBe(3);
	});
});

describe('comment navigation', () => {
	it('adds the comments hash only for comment-targeted post links', () => {
		expect(getPostPath('lemmy.example', 42)).toBe('/lemmy.example/post/42');
		expect(getPostPath('lemmy.example', 42, true)).toBe('/lemmy.example/post/42#comments');
	});

	it('handles each explicit scroll request once and never normal post opens', () => {
		expect(shouldHandleCommentsScroll(false, true, 0, -1)).toBe(false);
		expect(shouldHandleCommentsScroll(true, false, 1, 0)).toBe(false);
		expect(shouldHandleCommentsScroll(true, true, 0, -1)).toBe(true);
		expect(shouldHandleCommentsScroll(true, true, 1, 1)).toBe(false);
		expect(shouldHandleCommentsScroll(true, true, 2, 1)).toBe(true);
	});
});
