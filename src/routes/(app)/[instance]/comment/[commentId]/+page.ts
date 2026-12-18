import { fail } from '@sveltejs/kit';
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
		throw fail(404);
	}
	if (!commentView) {
		throw fail(404);
	}

	const [{ post_view }, childrenRes] = await Promise.all([
		client.getPost({ id: commentView.post.id }),
		client
			.getComments({ parent_id: commentId, max_depth: 8, type_: 'All', sort: 'Hot' })
			.catch(() => ({ comments: [] }))
	]);

	return {
		// the comment itself first, then its children, so rootCommentId
		// resolves in the single-comment-thread view
		commentViews: [commentView, ...childrenRes.comments],
		commentId,
		postView: post_view
	};
}) satisfies PageLoad;
