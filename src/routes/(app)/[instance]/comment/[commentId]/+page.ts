import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { profile } from '$lib/profiles/profiles';
import { get } from 'svelte/store';

export const load = (async ({ params }) => {
	const { client } = get(profile);
	const commentId = +params.commentId;

	// fetch the comment itself first — getComments({ parent_id }) would only
	// return its children, which broke the post context and the single-thread view
	let commentView;
	try {
		({ comment_view: commentView } = await client.getComment({ id: commentId }));
	} catch {
		throw error(404, 'Comment not found');
	}
	if (!commentView) {
		throw error(404, 'Comment not found');
	}

	const [{ post_view }, childrenRes] = await Promise.all([
		client.getPost({ id: commentView.post.id }),
		client
			.getComments({ parent_id: commentId, max_depth: 8, type_: 'All', sort: 'Hot' })
			.catch(() => ({ comments: [] }))
	]);

	// getComments({ parent_id }) returns the comment itself plus descendants,
	// so dedupe by comment id — duplicates would render the tree twice
	const seen = new Set<number>();
	const commentViews = [commentView, ...childrenRes.comments].filter((cv) => {
		if (seen.has(cv.comment.id)) {
			return false;
		}
		seen.add(cv.comment.id);
		return true;
	});

	return {
		commentViews,
		commentId,
		postView: post_view
	};
}) satisfies PageLoad;
