import type { CommentView } from 'lemmy-js-client';
import { describe, expect, it } from 'vitest';
import { isCommentPathCollapsed, type CommentBranch } from './comment-utils';
import { buildCommentChildIndex, buildCommentTree } from './comment-tree';

const comment = (id: number, path: string) => ({ comment: { id, path } }) as unknown as CommentView;

const ids = (tree: CommentBranch[]) => tree.map((b) => b.cv.comment.id);

const shape = (tree: CommentBranch[]) =>
	tree.map((b) => ({
		id: b.cv.comment.id,
		depth: b.depth,
		path: b.path,
		parentId: b.parentComment?.comment.id ?? null
	}));

// the previous recursive implementation from PostPage.svelte, kept as the spec
// the indexed helper must match
function referenceBuildCommentTree(
	path: string,
	commentViews: CommentView[],
	depth: number,
	collapsed: ReadonlySet<number>,
	parentComment?: CommentView
): CommentBranch[] {
	return commentViews
		.filter((cv) => {
			return cv.comment.path === path + '.' + cv.comment.id && !isCommentPathCollapsed(path, collapsed);
		})
		.map((cv) => {
			return [
				{ cv, depth, path, parentComment },
				...referenceBuildCommentTree(path + '.' + cv.comment.id, commentViews, depth + 1, collapsed, cv)
			];
		})
		.flat();
}

// deterministic pseudo-random tree (Park-Miller LCG), stable across runs
function generateCommentViews(count: number): CommentView[] {
	let seed = 42;
	const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
	const paths = new Map<number, string>();
	const views: CommentView[] = [];
	for (let id = 1; id <= count; id++) {
		// the parent is either the post root or an earlier comment, which produces
		// deep chains as well as bushy levels
		const parentId = id === 1 || random() < 0.15 ? 0 : 1 + Math.floor(random() * (id - 1));
		const parentPath = parentId === 0 ? '0' : paths.get(parentId)!;
		const path = `${parentPath}.${id}`;
		paths.set(id, path);
		views.push(comment(id, path));
	}
	return views;
}

// wraps a view so every `cv.comment` access is counted, to assert operation
// counts without wall-clock measurements
function countingView(view: CommentView, counter: { ops: number }): CommentView {
	return {
		get comment() {
			counter.ops++;
			return view.comment;
		}
	} as unknown as CommentView;
}

describe('buildCommentChildIndex', () => {
	it('groups direct children by parent path in load order', () => {
		const views = [comment(1, '0.1'), comment(5, '0.1.5'), comment(3, '0.1.3'), comment(2, '0.2')];
		const index = buildCommentChildIndex(views);
		expect(index.get('0')?.map((cv) => cv.comment.id)).toEqual([1, 2]);
		expect(index.get('0.1')?.map((cv) => cv.comment.id)).toEqual([5, 3]);
		expect(index.get('0.2')).toBeUndefined();
		expect(index.size).toBe(2);
	});

	it('skips views whose path does not end with their own id', () => {
		const index = buildCommentChildIndex([comment(1, '0.1'), comment(3, '0.1.99')]);
		expect(index.get('0')?.map((cv) => cv.comment.id)).toEqual([1]);
		expect(index.get('0.1')).toBeUndefined();
	});
});

describe('buildCommentTree nested fixture', () => {
	// load order deliberately differs from id order among siblings; comment 7 is
	// an orphan because its parent 9 was never loaded
	const views = [
		comment(1, '0.1'),
		comment(5, '0.1.5'),
		comment(3, '0.1.3'),
		comment(4, '0.1.3.4'),
		comment(2, '0.2'),
		comment(6, '0.2.6'),
		comment(7, '0.9.7')
	];

	it('flattens pre-order with siblings in load order, preserving depth, path and parentComment', () => {
		const tree = buildCommentTree('0', buildCommentChildIndex(views), new Set());
		expect(shape(tree)).toEqual([
			{ id: 1, depth: 0, path: '0', parentId: null },
			{ id: 5, depth: 1, path: '0.1', parentId: 1 },
			{ id: 3, depth: 1, path: '0.1', parentId: 1 },
			{ id: 4, depth: 2, path: '0.1.3', parentId: 3 },
			{ id: 2, depth: 0, path: '0', parentId: null },
			{ id: 6, depth: 1, path: '0.2', parentId: 2 }
		]);
	});

	it('matches the previous recursive implementation', () => {
		expect(buildCommentTree('0', buildCommentChildIndex(views), new Set())).toEqual(
			referenceBuildCommentTree('0', views, 0, new Set())
		);
	});

	it('starts at the given root path for single comment threads', () => {
		// viewing comment 3 (path 0.1.3) directly: getRootPath returns its parent
		// path '0.1', so the root comment and its siblings show at depth 0
		const tree = buildCommentTree('0.1', buildCommentChildIndex(views), new Set());
		expect(shape(tree)).toEqual([
			{ id: 5, depth: 0, path: '0.1', parentId: null },
			{ id: 3, depth: 0, path: '0.1', parentId: null },
			{ id: 4, depth: 1, path: '0.1.3', parentId: 3 }
		]);
		expect(tree).toEqual(referenceBuildCommentTree('0.1', views, 0, new Set()));
	});

	it('skips anomalous views whose path ends with a different id, like the recursive filter did', () => {
		const anomalous = [
			comment(1, '0.1'),
			comment(2, '0.1.2'),
			comment(3, '0.1.99'),
			comment(10, '0.1.10'),
			comment(100, '0.100')
		];
		const tree = buildCommentTree('0', buildCommentChildIndex(anomalous), new Set());
		expect(ids(tree)).toEqual([1, 2, 10, 100]);
		expect(tree).toEqual(referenceBuildCommentTree('0', anomalous, 0, new Set()));
	});
});

describe('buildCommentTree collapse handling', () => {
	const views = [
		comment(1, '0.1'),
		comment(5, '0.1.5'),
		comment(3, '0.1.3'),
		comment(4, '0.1.3.4'),
		comment(2, '0.2'),
		comment(6, '0.2.6'),
		comment(7, '0.9.7')
	];

	it.each([
		{ collapsed: [] as number[], expected: [1, 5, 3, 4, 2, 6] },
		{ collapsed: [3], expected: [1, 5, 3, 2, 6] },
		{ collapsed: [1], expected: [1, 2, 6] },
		{ collapsed: [5], expected: [1, 5, 3, 4, 2, 6] },
		{ collapsed: [3, 2], expected: [1, 5, 3, 2] },
		{ collapsed: [7], expected: [1, 5, 3, 4, 2, 6] },
		{ collapsed: [1, 2, 3, 4, 5, 6, 7], expected: [1, 2] }
	])('keeps collapsed comments visible but hides their subtrees: $collapsed', ({ collapsed, expected }) => {
		const collapsedSet = new Set(collapsed);
		const tree = buildCommentTree('0', buildCommentChildIndex(views), collapsedSet);
		expect(ids(tree)).toEqual(expected);
		expect(tree).toEqual(referenceBuildCommentTree('0', views, 0, collapsedSet));
	});

	it('shows nothing when the root path itself is collapsed', () => {
		const collapsed = new Set([1]);
		expect(buildCommentTree('0.1', buildCommentChildIndex(views), collapsed)).toEqual([]);
		expect(buildCommentTree('0.1', buildCommentChildIndex(views), collapsed)).toEqual(
			referenceBuildCommentTree('0.1', views, 0, collapsed)
		);
	});
});

describe('buildCommentTree page updates', () => {
	it('rebuilds the tree from a fresh index when a new page appends comments', () => {
		const page1 = [comment(1, '0.1'), comment(2, '0.2')];
		expect(ids(buildCommentTree('0', buildCommentChildIndex(page1), new Set()))).toEqual([1, 2]);

		// page 2 arrives and is appended to the store, so commentViews updates
		const page2 = [comment(3, '0.1.3'), comment(4, '0.2.4'), comment(5, '0.1.3.5')];
		const allViews = [...page1, ...page2];
		const tree = buildCommentTree('0', buildCommentChildIndex(allViews), new Set());
		expect(ids(tree)).toEqual([1, 3, 5, 2, 4]);
		expect(tree).toEqual(referenceBuildCommentTree('0', allViews, 0, new Set()));
	});

	it('re-walks the same index when only the collapsed set changes', () => {
		const views = [comment(1, '0.1'), comment(2, '0.2'), comment(3, '0.1.3'), comment(4, '0.1.3.4')];
		const index = buildCommentChildIndex(views);
		expect(ids(buildCommentTree('0', index, new Set()))).toEqual([1, 3, 4, 2]);
		expect(ids(buildCommentTree('0', index, new Set([3])))).toEqual([1, 3, 2]);
		expect(ids(buildCommentTree('0', index, new Set([1])))).toEqual([1, 2]);
		expect(ids(buildCommentTree('0', index, new Set()))).toEqual([1, 3, 4, 2]);
	});

	it('follows the store order when a new comment is prepended', () => {
		const views = [comment(9, '0.9'), comment(1, '0.1'), comment(2, '0.2'), comment(3, '0.1.3')];
		const tree = buildCommentTree('0', buildCommentChildIndex(views), new Set());
		expect(ids(tree)).toEqual([9, 1, 3, 2]);
		expect(tree).toEqual(referenceBuildCommentTree('0', views, 0, new Set()));
	});
});

describe('buildCommentTree with 1000 comments', () => {
	const views = generateCommentViews(1000);
	const collapseSets = [
		new Set<number>(),
		new Set(views.filter((_, i) => i % 3 === 0).map((cv) => cv.comment.id)),
		new Set([1]),
		new Set(views.filter((cv) => cv.comment.path.split('.').length > 6).map((cv) => cv.comment.id))
	];

	it('matches the recursive reference for every collapse state', () => {
		for (const collapsed of collapseSets) {
			expect(buildCommentTree('0', buildCommentChildIndex(views), collapsed)).toEqual(
				referenceBuildCommentTree('0', views, 0, collapsed)
			);
		}
	});

	it('builds index and tree in linear operations instead of quadratically re-filtering', () => {
		const collapsed = collapseSets[1];
		const counter = { ops: 0 };
		const counted = views.map((view) => countingView(view, counter));

		const index = buildCommentChildIndex(counted);
		const tree = buildCommentTree('0', index, collapsed);

		// same result as the plain fixture
		expect(ids(tree)).toEqual(ids(buildCommentTree('0', buildCommentChildIndex(views), collapsed)));
		// indexing touches every comment once, the traversal once per emitted branch,
		// so the total stays linear; the old recursive filter needed ~2 ops per
		// candidate per tree level, i.e. quadratic
		expect(counter.ops).toBeLessThanOrEqual(4 * views.length);

		// sanity check that the operation bound actually detects the quadratic approach
		const referenceCounter = { ops: 0 };
		const referenceCounted = views.map((view) => countingView(view, referenceCounter));
		referenceBuildCommentTree('0', referenceCounted, 0, collapsed);
		expect(referenceCounter.ops).toBeGreaterThan(4 * views.length);
	});
});
