import { get } from 'svelte/store';
import type { CommentSortType, ListingType, CommentView, PostView, SortType } from 'lemmy-js-client';
import { profile } from './profiles/profiles';
import { getSoftwareProfile } from './piefed/software';
import { applyFeedOnlyReadFilter } from './feeds/posts/read-filter';

export interface ApiFeedLoad {
	postViews: PostView[];
	commentViews: CommentView[];
	// Counts before any client-side filter. Pagination must use these raw
	// counts, otherwise a fully read raw page looks like the end of the feed.
	rawPostCount: number;
	rawCommentCount: number;
	query: {
		type: string;
		sort: string;
		listing: string;
	};
}

const validCommentSortTypes = ['Hot', 'Top', 'New', 'Old'],
	commentSortFallback = 'Hot';

function getCommentSort(sort: string): CommentSortType {
	// if the comment sort type isn't valid for comments, default to something that works
	if (!sort || !validCommentSortTypes.includes(sort)) {
		return commentSortFallback;
	}
	return sort as CommentSortType;
}

interface FeedDataQuery {
	username?: string;
	communityName?: string;
	page?: number;
	type?: string;
	sort?: string;
	listing?: string;
	// force read posts into the response (used by the background read-state
	// sync, which needs the read flags even when the feed hides read posts)
	includeRead?: boolean;
}

export const loadFeedData = async (filters: FeedDataQuery): Promise<ApiFeedLoad> => {
	const currentProfile = get(profile),
		{ client, settings } = currentProfile,
		software = getSoftwareProfile(currentProfile.instance),
		page = Number(filters.page ?? '1'),
		selectedType = filters.type ?? (filters.username ? 'Overview' : 'Posts'),
		selectedListing = filters.listing,
		selectedSort = filters.sort,
		defaultNonUserSort = settings.default_sort_type,
		postQuery = {
			sort:
				(selectedSort as SortType) ||
				// user queries don't have a 'Hot' sort, so the default shouldn't be used
				(filters.username ? 'New' : defaultNonUserSort),
			listing: (selectedListing as ListingType) || settings.default_listing_type,
			type: selectedType
		},
		typePosts = selectedType === 'Posts',
		typeSaved = selectedType === 'Saved',
		// read posts are only hidden in the personal home feed, never in
		// community or user profile feeds
		showRead =
			filters.includeRead === true || filters.communityName || filters.username ? true : settings.show_read_posts;

	// can't filter posts by username, have to get them from a different api,
	// but when filtering saved posts we just want to use the normal post query
	if (filters.username) {
		const userDetails = await client.getPersonDetails({
			sort: postQuery.sort,
			username: filters.username,
			limit: 50,
			page,
			saved_only: typeSaved
		});

		return {
			query: postQuery,
			postViews: userDetails.posts,
			commentViews: userDetails.comments,
			rawPostCount: userDetails.posts.length,
			rawCommentCount: userDetails.comments.length
		};
	}

	if (typePosts || typeSaved) {
		const { posts: rawPosts } = await client.getPosts({
			limit: 50,
			page,
			community_name: filters.communityName ?? undefined,
			sort: postQuery.sort,
			type_: postQuery.listing,
			// PieFed has no show_read query parameter and its server flag is
			// deliberately left untouched; filter locally below instead.
			show_read: software.api === 'piefed-alpha' ? undefined : showRead
		});
		const postViews = applyFeedOnlyReadFilter(rawPosts, software.api, showRead);

		return {
			postViews,
			query: postQuery,
			commentViews: [],
			rawPostCount: rawPosts.length,
			rawCommentCount: 0
		};
	} else {
		const query = {
			type: selectedType,
			listing: (selectedListing as ListingType) || settings.default_listing_type,
			sort: getCommentSort(selectedSort as CommentSortType)
		};

		const { comments: rawComments } = await client.getComments({
			page,
			sort: query.sort,
			type_: query.listing,
			community_name: filters.communityName ?? undefined
		});

		return {
			postViews: [],
			query,
			commentViews: rawComments,
			rawPostCount: 0,
			rawCommentCount: rawComments.length
		};
	}
};
