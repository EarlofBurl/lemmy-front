import type { ApiFlavor } from '$lib/piefed/types';

/**
 * PieFed's server-side show_read_posts flag filters every post/list feed.
 * Fedi-Front therefore keeps that server flag untouched and applies its
 * feed-only hide-read choice locally. `showRead` is already forced to true
 * for includeRead sync, community feeds and user profiles by feed-query.ts.
 */
export function applyFeedOnlyReadFilter<T extends { read: boolean }>(
	posts: T[],
	api: ApiFlavor,
	showRead: boolean
): T[] {
	return api === 'piefed-alpha' && !showRead ? posts.filter((post) => !post.read) : posts;
}

/** Keep the local PieFed choice during site refreshes; Lemmy uses the server value. */
export function showReadPostsForProfile(api: ApiFlavor, localValue: boolean, serverValue: boolean): boolean {
	return api === 'piefed-alpha' ? localValue : serverValue;
}
