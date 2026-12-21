import type { CommentView } from 'lemmy-js-client';
import { isCommentPathCollapsed, type CommentBranch } from './comment-utils';

/**
 * Direct children of a comment path, keyed by the parent path (e.g. '0.1'),
 * in the order the comment views were loaded in.
 */
export type CommentChildIndex = ReadonlyMap<string, readonly CommentView[]>;

/**
 * Indexes comment views by their parent path in a single pass, so building the
 * tree never has to filter the full comment list again at every node.
 *
 * A comment view belongs to the parent path `p` when its own path is exactly
 * `p.<id>`. Views whose path doesn't end with their own id could never match the
 * recursive parent filter and are skipped here as well.
 */
export function buildCommentChildIndex(commentViews: readonly CommentView[]): CommentChildIndex {
	const index = new Map<string, CommentView[]>();
	for (const cv of commentViews) {
		const comment = cv.comment;
		const suffix = `.${comment.id}`;
		if (!comment.path.endsWith(suffix)) {
			continue;
		}
		const parentPath = comment.path.slice(0, comment.path.length - suffix.length);
		const children = index.get(parentPath);
		if (children) {
			children.push(cv);
		} else {
			index.set(parentPath, [cv]);
		}
	}
	return index;
}

interface PendingBranch {
	cv: CommentView;
	depth: number;
	// the parent path this comment was found under
	path: string;
	parentComment: CommentView | undefined;
	// whether any segment of this comment's own path is collapsed, which hides its children
	subtreeCollapsed: boolean;
}

/**
 * Flattens the indexed comments into the display tree starting at `rootPath`.
 *
 * Produces the same branches as recursively filtering the full comment list at
 * every node (pre-order, siblings in load order, `path` is the parent path and
 * `parentComment` the direct parent view), but walks the parent-path index
 * instead. Both indexing and collapse handling are O(n): a collapsed comment
 * stays visible while its subtree is skipped, which is tracked with a flag
 * carried down the traversal instead of re-checking every path segment.
 */
export function buildCommentTree(
	rootPath: string,
	index: CommentChildIndex,
	collapsed: ReadonlySet<number>
): CommentBranch[] {
	const branches: CommentBranch[] = [];
	const stack: PendingBranch[] = [];

	const pushChildren = (
		path: string,
		depth: number,
		parentComment: CommentView | undefined,
		ancestorsCollapsed: boolean
	): void => {
		const children = index.get(path);
		if (!children) {
			return;
		}
		// push in reverse so the stack pops them in load order
		for (let i = children.length - 1; i >= 0; i--) {
			const cv = children[i];
			stack.push({
				cv,
				depth,
				path,
				parentComment,
				subtreeCollapsed: ancestorsCollapsed || collapsed.has(cv.comment.id)
			});
		}
	};

	// the root level itself may be collapsed (e.g. when viewing a single comment
	// thread whose parent path contains a collapsed comment)
	if (!isCommentPathCollapsed(rootPath, collapsed)) {
		pushChildren(rootPath, 0, undefined, false);
	}

	while (stack.length > 0) {
		const next = stack.pop()!;
		branches.push({ cv: next.cv, depth: next.depth, path: next.path, parentComment: next.parentComment });
		if (next.subtreeCollapsed) {
			continue;
		}
		pushChildren(next.path + '.' + next.cv.comment.id, next.depth + 1, next.cv, next.subtreeCollapsed);
	}

	return branches;
}
