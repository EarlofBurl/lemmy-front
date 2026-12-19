/**
 * LemmyHttp methods implemented by the PieFed adapter.
 *
 * Keep this list and the adapter's `supported` object in sync. The adapter
 * uses PiefedMethod as a Record key so TypeScript rejects missing methods;
 * the unit tests also compare the runtime keys with this list.
 */
export const PIEFED_SUPPORTED_METHODS = [
	'login',
	'getSite',
	'getPosts',
	'getPost',
	'getComment',
	'getComments',
	'getCommunity',
	'getPersonDetails',
	'getUnreadCount',
	'likePost',
	'likeComment',
	'createComment',
	'savePost',
	'saveComment',
	'markPostAsRead',
	'markCommentReplyAsRead',
	'markPersonMentionAsRead',
	'markPrivateMessageAsRead',
	'markAllAsRead',
	'getReplies',
	'getPersonMentions',
	'getPrivateMessages',
	'createPost',
	'search',
	'editPost',
	'editComment',
	'followCommunity',
	'listCommunities',
	'getFederatedInstances',
	'getSiteMetadata',
	'uploadImage',
	'blockPerson',
	'blockCommunity',
	'blockInstance',
	'deletePost',
	'deleteComment',
	'deletePrivateMessage',
	'createPrivateMessage',
	'editPrivateMessage',
	'saveUserSettings'
] as const;

export type PiefedMethod = (typeof PIEFED_SUPPORTED_METHODS)[number];

export const ALPHA_POST_LIST_SORTS = [
	'Hot',
	'Top',
	'TopHour',
	'TopSixHour',
	'TopTwelveHour',
	'TopWeek',
	'TopDay',
	'TopMonth',
	'TopThreeMonths',
	'TopSixMonths',
	'TopNineMonths',
	'TopYear',
	'TopAll',
	'New',
	'Old',
	'Scaled',
	'Active'
] as const;

export const ALPHA_DEFAULT_SORTS = ['Hot', 'Top', 'New', 'Active', 'Old', 'Scaled'] as const;
