import type { Community } from 'lemmy-js-client';
import type { ContentView, ContentViewComment, ContentViewPost } from '$lib/content-views';

/*
 * Pure aggregations for the moderator "vibe check" on profile pages. Kept
 * separate from the page so they can be unit tested and only run when the
 * vibe check is actually visible (iAmAMod && vibeCheckOpen).
 */

export function filterProfilePosts(items: ContentView[]): ContentViewPost[] {
	return items.filter((cv): cv is ContentViewPost => cv.type === 'post');
}

export function filterProfileComments(items: ContentView[]): ContentViewComment[] {
	return items.filter((cv): cv is ContentViewComment => cv.type === 'comment');
}

export function sumVibeScores(items: readonly { score: number }[]): number {
	return items.reduce((total, cv) => total + cv.score, 0);
}

export interface VibeCommunityScore {
	community: Community;
	score: number;
}

export function aggregateVibeCommunities(
	posts: ContentViewPost[],
	comments: ContentViewComment[]
): VibeCommunityScore[] {
	return Array.from(
		([...posts, ...comments] as (ContentViewPost | ContentViewComment)[])
			.reduce((done, cv) => {
				const communityId = cv.view.community.id;
				const current = done.get(communityId);
				if (current) {
					done.set(communityId, {
						...current,
						score: current.score + cv.score
					});
				} else {
					done.set(communityId, { score: cv.score, community: cv.view.community });
				}
				return done;
			}, new Map<number, VibeCommunityScore>())
			.values()
	).sort((a, b) => {
		return b.score - a.score;
	});
}
