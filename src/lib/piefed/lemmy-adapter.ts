/**
 * LemmyHttp-compatible adapter over the PieFed alpha API (PoC).
 *
 * Implements the read paths the app needs for browsing (site, login,
 * posts, post, comments, community, person, unread count) by mapping
 * PieFed alpha responses into lemmy-js-client shapes. Every other method
 * throws a PiefedUnsupportedError with a clear message — feature gating
 * in the UI comes later, for the PoC a loud error beats silent breakage.
 */
import type {
	BlockCommunity,
	BlockInstance,
	BlockPerson,
	CommentReply,
	CommentReplyView,
	CommunityAggregates,
	CommunityModeratorView,
	CommunityView,
	CreatePrivateMessage,
	DeleteComment,
	DeletePost,
	DeletePrivateMessage,
	EditPrivateMessage,
	FollowCommunity,
	GetCommentsResponse,
	GetCommunityResponse,
	GetPersonDetailsResponse,
	GetPostResponse,
	GetPostsResponse,
	GetSiteMetadata,
	GetSiteResponse,
	GetUnreadCountResponse,
	LemmyHttp,
	ListCommunities,
	LocalUser,
	Login,
	LoginResponse,
	MyUserInfo,
	Person,
	PersonMention,
	PersonMentionView,
	PersonView,
	PrivateMessage,
	PrivateMessageView,
	SaveUserSettings
} from 'lemmy-js-client';
import {
	PiefedClient,
	mapComment,
	mapCommentCounts,
	mapCommunity,
	mapPerson,
	mapSite,
	mapPost,
	mapPostView,
	mapCommentView,
	type AlphaCommentReplyView,
	type AlphaCommunityViewRaw,
	type AlphaSearchResponse,
	type AlphaMyUserResponse,
	type AlphaPersonViewRaw,
	type AlphaPrivateMessageView,
	type PiefedApiError
} from './client';
import type { PiefedMethod } from './capabilities';

export class PiefedUnsupportedError extends Error {
	constructor(method: string) {
		super(`"${method}" is not supported on PieFed yet (PoC)`);
		this.name = 'PiefedUnsupportedError';
	}
}

function num(v: number | string | undefined): number {
	const n = Number(v);
	return Number.isFinite(n) ? n : 0;
}

function mapCommunityView(v: AlphaCommunityViewRaw): CommunityView {
	const c = v.counts;
	const counts: CommunityAggregates = {
		community_id: v.community.id,
		subscribers: num(c.total_subscriptions_count) || num(c.subscriptions_count),
		posts: num(c.post_count),
		comments: num(c.post_reply_count),
		published: typeof c.published === 'string' ? c.published : v.community.published,
		users_active_day: num(c.active_daily),
		users_active_week: num(c.active_weekly),
		users_active_month: num(c.active_monthly),
		users_active_half_year: num(c.active_6monthly),
		subscribers_local: 0
	};
	return {
		community: mapCommunity(v.community),
		subscribed: v.subscribed as CommunityView['subscribed'],
		blocked: v.blocked,
		counts,
		banned_from_community: false
	};
}

function mapPersonView(v: AlphaPersonViewRaw): PersonView {
	const person: Person = { ...mapPerson(v.person), bio: v.person.about };
	return {
		person,
		counts: {
			person_id: v.person.id,
			post_count: v.counts.post_count ?? 0,
			comment_count: v.counts.comment_count ?? 0
		},
		is_admin: v.is_admin
	};
}

/** Maps the alpha /user/me response into a Lemmy MyUserInfo (best effort). */
function mapMyUser(me: AlphaMyUserResponse): MyUserInfo {
	const lu = me.local_user_view?.local_user ?? {};
	const personId = lu.person_id ?? lu.user_id ?? me.local_user_view?.person?.id ?? 0;
	const localUser = {
		id: lu.id ?? personId,
		person_id: personId,
		show_nsfw: (lu.show_nsfw as boolean) ?? true,
		theme: (lu.theme as string) ?? 'browser',
		default_sort_type: (lu.default_sort_type as LocalUser['default_sort_type']) ?? 'Active',
		default_listing_type: (lu.default_listing_type as LocalUser['default_listing_type']) ?? 'All',
		interface_language: (lu.interface_language as string) ?? 'en',
		show_avatars: (lu.show_avatars as boolean) ?? true,
		// alpha stores this as email_unread; keep the old field as fallback
		send_notifications_to_email: (lu.email_unread as boolean) ?? (lu.send_notifications_to_email as boolean) ?? false,
		show_scores: (lu.show_scores as boolean) ?? true,
		show_bot_accounts: (lu.show_bot_accounts as boolean) ?? true,
		show_read_posts: (lu.show_read_posts as boolean) ?? true,
		email_verified: (lu.email_verified as boolean) ?? false,
		accepted_application: (lu.accepted_application as boolean) ?? true,
		open_links_in_new_tab: (lu.open_links_in_new_tab as boolean) ?? false,
		blur_nsfw: (lu.blur_nsfw as boolean) ?? true,
		auto_expand: (lu.auto_expand as boolean) ?? false,
		infinite_scroll_enabled: (lu.infinite_scroll_enabled as boolean) ?? true,
		admin: (lu.admin as boolean) ?? false,
		post_listing_mode: (lu.post_listing_mode as LocalUser['post_listing_mode']) ?? 'Card',
		enable_keyboard_navigation: (lu.enable_keyboard_navigation as boolean) ?? true,
		enable_animated_images: (lu.enable_animated_images as boolean) ?? true,
		collapse_bot_comments: (lu.collapse_bot_comments as boolean) ?? false
	} as LocalUser;

	const person = me.local_user_view?.person;
	return {
		local_user_view: {
			local_user: localUser,
			local_user_vote_display_mode: {
				local_user_id: personId,
				score: true,
				upvotes: true,
				downvotes: true,
				upvote_percentage: false
			},
			person: person ? { ...mapPerson(person), bio: (person as { about?: string }).about } : ({} as Person),
			counts: {
				person_id: personId,
				post_count: me.local_user_view?.counts?.post_count ?? 0,
				comment_count: me.local_user_view?.counts?.comment_count ?? 0
			}
		},
		follows: (me.follows ?? []) as MyUserInfo['follows'],
		moderates: (me.moderates ?? []) as MyUserInfo['moderates'],
		community_blocks: (me.community_blocks ?? []) as MyUserInfo['community_blocks'],
		instance_blocks: (me.instance_blocks ?? []) as MyUserInfo['instance_blocks'],
		person_blocks: (me.person_blocks ?? []) as MyUserInfo['person_blocks'],
		// alpha returns LanguageView objects; the app expects language ids
		discussion_languages: (me.discussion_languages ?? []).map((l: unknown) => {
			if (typeof l === 'number') return l;
			const o = l as { id?: number; language?: { id?: number }; language_id?: number };
			return o.id ?? o.language_id ?? o.language?.id ?? 0;
		}) as MyUserInfo['discussion_languages']
	};
}

/** Maps an alpha reply/mention view into a Lemmy CommentReplyView. */
function mapCommentReplyView(v: AlphaCommentReplyView): CommentReplyView {
	const reply: CommentReply = (v.comment_reply ?? v.person_mention) as CommentReply;
	return {
		comment_reply: reply,
		comment: mapComment(v.comment),
		creator: mapPerson(v.creator),
		post: mapPost(v.post),
		community: mapCommunity(v.community),
		recipient: mapPerson(v.recipient),
		counts: mapCommentCounts(v.counts),
		creator_banned_from_community: v.creator_banned_from_community ?? false,
		banned_from_community: v.banned_from_community ?? false,
		creator_is_moderator: v.creator_is_moderator ?? false,
		creator_is_admin: v.creator_is_admin ?? false,
		creator_blocked: v.creator_blocked ?? false,
		subscribed: (v.subscribed ?? 'NotSubscribed') as CommentReplyView['subscribed'],
		saved: v.saved ?? false,
		my_vote: v.my_vote
	};
}

/** Maps an alpha mention view into a Lemmy PersonMentionView. */
function mapPersonMentionView(v: AlphaCommentReplyView): PersonMentionView {
	const base = mapCommentReplyView(v);
	const mention = (v.person_mention ?? v.comment_reply) as PersonMention;
	return {
		person_mention: mention,
		comment: base.comment,
		creator: base.creator,
		post: base.post,
		community: base.community,
		recipient: base.recipient,
		counts: base.counts,
		creator_banned_from_community: base.creator_banned_from_community,
		banned_from_community: base.banned_from_community,
		creator_is_moderator: base.creator_is_moderator,
		creator_is_admin: base.creator_is_admin,
		creator_blocked: base.creator_blocked,
		subscribed: base.subscribed,
		saved: base.saved,
		my_vote: base.my_vote
	};
}

/** Maps an alpha PM view into a Lemmy PrivateMessageView. */
function mapPrivateMessageView(v: AlphaPrivateMessageView): PrivateMessageView {
	const pm: PrivateMessage = {
		id: v.private_message.id,
		creator_id: v.private_message.creator_id,
		recipient_id: v.private_message.recipient_id,
		content: v.private_message.content,
		deleted: v.private_message.deleted,
		read: v.private_message.read,
		published: v.private_message.published,
		updated: v.private_message.updated,
		ap_id: v.private_message.ap_id,
		local: v.private_message.local
	};
	return {
		private_message: pm,
		creator: mapPerson(v.creator),
		recipient: mapPerson(v.recipient)
	};
}

type SupportedFn = (...args: never[]) => Promise<unknown>;

/**
 * The implemented LemmyHttp surface. Keyed by PiefedMethod so TypeScript
 * rejects missing methods and typos (extra keys fail the object-literal
 * check); unit tests additionally compare the runtime keys with
 * PIEFED_SUPPORTED_METHODS.
 *
 * NOTE: getJwt is only ever evaluated at call time (in the proxy below),
 * never during creation — profiles.ts creates clients during its own
 * module init, and resolving the profile store then would hit the TDZ.
 */
export function buildSupportedMethods(
	client: PiefedClient,
	getJwt?: () => string | undefined
): Record<PiefedMethod, SupportedFn> {
	return {
		login: async (form: Login): Promise<LoginResponse> => {
			const res = await client.login(form.username_or_email, form.password);
			return { jwt: res.jwt, registration_created: false, verify_email_sent: false };
		},
		getSite: async (): Promise<GetSiteResponse> => {
			const res = await client.getAlphaSite();
			const site = mapSite(res);
			if (res.my_user) {
				// Prefer the atomic site response. A separate /user/me failure must
				// not turn a valid session into a false expiration/logout.
				site.my_user = mapMyUser(res.my_user);
			} else if (getJwt?.()) {
				// Older alpha versions need the fallback. Errors propagate: only
				// the API's 401/not_logged_in handling may expire the session.
				site.my_user = mapMyUser(await client.getMyUser());
			}
			return site;
		},
		getPosts: async (form: {
			limit?: number;
			page?: number;
			sort?: string;
			type_?: string;
			community_name?: string;
			saved_only?: boolean;
			liked_only?: boolean;
		}): Promise<GetPostsResponse> => client.getPosts(form),
		getPost: async (form: { id?: number }): Promise<GetPostResponse> => {
			const res = await client.getPost(form.id ?? 0);
			return {
				post_view: mapPostView(res.post_view),
				community_view: mapCommunityView(res.community_view),
				moderators: (res.moderators ?? []) as CommunityModeratorView[],
				cross_posts: (res.cross_posts ?? []).map(mapPostView)
			};
		},
		getComment: async (form: { id?: number }) => {
			const res = await client.getComment(form.id ?? 0);
			return { comment_view: mapCommentView(res.comment_view) };
		},
		getComments: async (form: {
			limit?: number;
			page?: number;
			post_id?: number;
			parent_id?: number;
			sort?: string;
			type_?: string;
			max_depth?: number;
			depth_first?: boolean;
		}): Promise<GetCommentsResponse> => client.getComments(form),
		getCommunity: async (form: { id?: number; name?: string }): Promise<GetCommunityResponse> => {
			const res = await client.getCommunity(form);
			return {
				community_view: mapCommunityView(res.community_view),
				moderators: (res.moderators ?? []) as CommunityModeratorView[],
				discussion_languages: (res.discussion_languages ?? []) as GetCommunityResponse['discussion_languages']
			};
		},
		getPersonDetails: async (form: {
			username?: string;
			person_id?: number;
			limit?: number;
			page?: number;
			sort?: string;
			saved_only?: boolean;
		}): Promise<GetPersonDetailsResponse> => {
			const res = await client.getPersonDetails(form);
			return {
				person_view: mapPersonView(res.person_view),
				posts: (res.posts ?? []).map(mapPostView),
				comments: (res.comments ?? []).map(mapCommentView),
				moderates: (res.moderates ?? []) as CommunityModeratorView[]
			};
		},
		getUnreadCount: async (): Promise<GetUnreadCountResponse> => client.getUnreadCount(),
		// write paths — the alpha forms are nearly identical to Lemmy's
		likePost: async (form: { post_id: number; score: number }) => {
			const res = await client.likePost(form);
			return { post_view: mapPostView(res.post_view) };
		},
		likeComment: async (form: { comment_id: number; score: number }) => {
			const res = await client.likeComment(form);
			return { comment_view: mapCommentView(res.comment_view), recipient_ids: res.recipient_ids ?? [] };
		},
		createComment: async (form: { content: string; post_id: number; parent_id?: number; language_id?: number }) => {
			const res = await client.createComment(form);
			return { comment_view: mapCommentView(res.comment_view), recipient_ids: res.recipient_ids ?? [] };
		},
		savePost: async (form: { post_id: number; save: boolean }) => {
			const res = await client.savePost(form);
			return { post_view: mapPostView(res.post_view) };
		},
		saveComment: async (form: { comment_id: number; save: boolean }) => {
			const res = await client.saveComment(form);
			return { comment_view: mapCommentView(res.comment_view), recipient_ids: res.recipient_ids ?? [] };
		},
		markPostAsRead: async (form: { post_ids: number[]; read: boolean }) => client.markPostAsRead(form),
		markCommentReplyAsRead: async (form: { comment_reply_id: number; read: boolean }) => {
			const res = await client.markCommentReplyAsRead(form);
			return { comment_reply_view: mapCommentReplyView(res.comment_reply_view) };
		},
		markPersonMentionAsRead: async (form: { person_mention_id: number; read: boolean }) => {
			const res = await client.markPersonMentionAsRead(form);
			return { person_mention_view: mapPersonMentionView(res.comment_reply_view) };
		},
		markPrivateMessageAsRead: async (form: { private_message_id: number; read: boolean }) => {
			const res = await client.markPrivateMessageAsRead(form);
			return { private_message_view: mapPrivateMessageView(res.private_message_view) };
		},
		markAllAsRead: async () => {
			await client.markAllAsRead();
			return { replies: [] };
		},
		getReplies: async (form: { sort?: string; page?: number; limit?: number; unread_only?: boolean }) => {
			const res = await client.getReplies(form);
			return { replies: (res.replies ?? []).map(mapCommentReplyView) };
		},
		getPersonMentions: async (form: { sort?: string; page?: number; limit?: number; unread_only?: boolean }) => {
			const res = await client.getPersonMentions(form);
			return { mentions: (res.replies ?? []).map(mapPersonMentionView) };
		},
		getPrivateMessages: async (form: { unread_only?: boolean; page?: number; limit?: number; creator_id?: number }) => {
			const res = await client.getPrivateMessages(form);
			return { private_messages: (res.private_messages ?? []).map(mapPrivateMessageView) };
		},
		createPost: async (form: {
			name: string;
			community_id: number;
			url?: string;
			body?: string;
			nsfw?: boolean;
			language_id?: number;
			alt_text?: string;
		}) => {
			const res = await client.createPost(form);
			return { post_view: mapPostView(res.post_view) };
		},
		search: async (form: {
			q: string;
			type_?: string;
			sort?: string;
			listing_type?: string;
			page?: number;
			limit?: number;
			community_id?: number;
			community_name?: string;
		}) => {
			// PieFed rejects type_=All — fan out into the four concrete
			// types and merge the results into one Lemmy SearchResponse
			if (form.type_ === 'All' || !form.type_) {
				const [posts, comments, communities, users] = await Promise.all([
					client.search({ ...form, type_: 'Posts' }),
					client.search({ ...form, type_: 'Comments' }),
					client.search({ ...form, type_: 'Communities' }),
					client.search({ ...form, type_: 'Users' })
				]);
				return {
					type_: 'All',
					posts: (posts.posts ?? []).map(mapPostView),
					comments: (comments.comments ?? []).map(mapCommentView),
					communities: (communities.communities ?? []).map(mapCommunityView),
					users: (users.users ?? []).map(mapPersonView)
				};
			}
			const res: AlphaSearchResponse = await client.search(form);
			return {
				type_: res.type_ ?? form.type_,
				posts: (res.posts ?? []).map(mapPostView),
				comments: (res.comments ?? []).map(mapCommentView),
				communities: (res.communities ?? []).map(mapCommunityView),
				users: (res.users ?? []).map(mapPersonView)
			};
		},
		editPost: async (form: {
			post_id: number;
			name?: string;
			url?: string;
			body?: string;
			nsfw?: boolean;
			language_id?: number;
			alt_text?: string;
		}) => {
			const res = await client.editPost(form);
			return { post_view: mapPostView(res.post_view) };
		},
		editComment: async (form: { comment_id: number; content: string; language_id?: number }) => {
			const res = await client.editComment(form);
			return { comment_view: mapCommentView(res.comment_view), recipient_ids: res.recipient_ids ?? [] };
		},
		// phase-1 core (contracts verified against the alpha 1.9 OpenAPI specs)
		followCommunity: async (form: FollowCommunity) => {
			const res = await client.followCommunity(form);
			return {
				community_view: mapCommunityView(res.community_view),
				discussion_languages: res.discussion_languages ?? []
			};
		},
		listCommunities: async (form: ListCommunities) => {
			// sort is normalized onto the alpha enum inside the client
			const res = await client.listCommunities(form);
			return { communities: (res.communities ?? []).map(mapCommunityView) };
		},
		getFederatedInstances: async () => {
			const res = await client.getFederatedInstances();
			const fi = res.federated_instances;
			// alpha instances carry no federation_state (optional in the lemmy type)
			return {
				federated_instances: {
					linked: fi?.linked ?? [],
					allowed: fi?.allowed ?? [],
					blocked: fi?.blocked ?? []
				}
			};
		},
		getSiteMetadata: async (form: GetSiteMetadata) => {
			const res = await client.getSiteMetadata(form);
			// alpha SiteMetadataView has no content_type (optional in LinkMetadata)
			return { metadata: { ...res.metadata } };
		},
		uploadImage: async (form: { image: File | Blob }) => {
			// browser-only PoC: the app always passes a File (lemmy-js-client's
			// UploadImage also allows a Node Buffer, which never occurs here)
			const res = await client.uploadImage(form);
			// pictrs-compatible shape minus delete_url: alpha has no token-based
			// delete URL (POST /image/delete takes the file instead), and the app
			// no-ops the delete button when delete_url is absent — do not fabricate one
			return { msg: 'ok', url: res.url };
		},
		blockPerson: async (form: BlockPerson) => {
			const res = await client.blockPerson(form);
			return { person_view: mapPersonView(res.person_view), blocked: res.blocked };
		},
		blockCommunity: async (form: BlockCommunity) => {
			const res = await client.blockCommunity(form);
			return { community_view: mapCommunityView(res.community_view), blocked: res.blocked };
		},
		blockInstance: async (form: BlockInstance) => {
			const res = await client.blockInstance(form);
			// lemmy-js-client 0.19.6 BlockInstanceResponse is {blocked} only — exact match
			return { blocked: res.blocked };
		},
		deletePost: async (form: DeletePost) => {
			const res = await client.deletePost(form);
			return { post_view: mapPostView(res.post_view) };
		},
		deleteComment: async (form: DeleteComment) => {
			const res = await client.deleteComment(form);
			// lemmy CommentResponse requires recipient_ids; alpha omits them
			return { comment_view: mapCommentView(res.comment_view), recipient_ids: res.recipient_ids ?? [] };
		},
		deletePrivateMessage: async (form: DeletePrivateMessage) => {
			const res = await client.deletePrivateMessage(form);
			return { private_message_view: mapPrivateMessageView(res.private_message_view) };
		},
		createPrivateMessage: async (form: CreatePrivateMessage) => {
			const res = await client.createPrivateMessage(form);
			return { private_message_view: mapPrivateMessageView(res.private_message_view) };
		},
		editPrivateMessage: async (form: EditPrivateMessage) => {
			const res = await client.editPrivateMessage(form);
			return { private_message_view: mapPrivateMessageView(res.private_message_view) };
		},
		saveUserSettings: async (form: SaveUserSettings) => {
			// the client maps the form onto the alpha body (omitting
			// show_read_posts and other unsupported fields); alpha answers
			// {my_user}, Lemmy expects a plain SuccessResponse
			await client.saveUserSettings(form);
			return { success: true };
		}
	};
}

/**
 * Wraps a PiefedClient so it can be used wherever the app expects a
 * LemmyHttp. Unsupported methods throw PiefedUnsupportedError.
 *
 * `onExpire` (optional third arg) is invoked when the API reports an
 * expired/invalid session (HTTP 401 or error code `not_logged_in`).
 * Wiring it into lemmy-client.ts is left to the parent change.
 */
export function createPiefedLemmyHttp(
	baseUrl: string,
	getJwt?: () => string | undefined,
	onExpire?: (error: PiefedApiError) => void
): LemmyHttp {
	const client = new PiefedClient(baseUrl);
	client.onExpire = onExpire;
	const supported = buildSupportedMethods(client, getJwt);

	return new Proxy({} as LemmyHttp, {
		get(_target, prop: string | symbol) {
			if (prop === 'then' || typeof prop === 'symbol') return undefined;
			if (prop === 'setJwt') {
				return (token: string | undefined) => client.setJwt(token);
			}
			// refresh the token at call time (login rotates it)
			client.setJwt(getJwt?.());
			const fn = supported[prop as PiefedMethod];
			if (fn) {
				return fn;
			}
			return () => {
				// reject asynchronously so the app's .catch()/try-catch error
				// handling keeps working instead of crashing synchronously
				return Promise.reject(new PiefedUnsupportedError(prop));
			};
		}
	});
}
