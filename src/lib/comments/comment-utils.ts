import type { CommentView } from 'lemmy-js-client';

// TODO rewrite to include less abbreviations, more convenience stuff like the comment ID
export interface CommentBranch {
	cv: CommentView;
	depth: number;
	path: string;
	parentComment?: CommentView;
}

// some API methods exported by the Comment component so a consumer of Comment can trigger
// actions with hotkeys caught by some parent element
export interface CommentAPI {
	upvote: () => Promise<unknown>;
	downvote: () => Promise<unknown>;
	save: () => Promise<unknown>;
}

export function isCommentPathCollapsed(path: string, collapsedCommentIds: ReadonlySet<number>): boolean {
	if (collapsedCommentIds.size === 0) {
		return false;
	}
	return path.split('.').some((id) => collapsedCommentIds.has(Number(id)));
}

export function getReplyCommentIds(commentViews: CommentView[], rootCommentId: number | null): number[] {
	if (rootCommentId === null) {
		// Lemmy paths start at 0: 0.<id> is top-level, longer paths are replies.
		return commentViews.filter((cv) => cv.comment.path.split('.').length > 2).map((cv) => cv.comment.id);
	}

	const rootPath = commentViews.find((cv) => cv.comment.id === rootCommentId)?.comment.path;
	if (!rootPath) {
		return [];
	}

	const replyPrefix = `${rootPath}.`;
	return commentViews
		.filter((cv) => cv.comment.id !== rootCommentId && cv.comment.path.startsWith(replyPrefix))
		.map((cv) => cv.comment.id);
}
