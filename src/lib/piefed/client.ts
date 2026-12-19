/**
 * PieFed proof of concept — NOT wired into the app yet.
 *
 * PieFed intentionally does not implement the Lemmy API: only /api/v3/site
 * exists on the v3 path, everything else 404s. The real API lives under
 * /api/alpha/* with similar-but-different response shapes.
 *
 * This module is a mapping layer: it speaks the PieFed alpha API and
 * returns objects shaped like the lemmy-js-client types the app already
 * uses, so the existing UI code can consume them unchanged. Detection
 * defaults to 'lemmy', so nothing changes for existing instances.
 *
 * Verified against piefed.social (2026-12-16), see piefed-phase0 notes.
 */
import type {
	Comment,
	CommentAggregates,
	CommentView,
	Community,
	GetCommentsResponse,
	GetPostsResponse,
	GetSiteResponse,
	GetUnreadCountResponse,
	SuccessResponse,
	Person,
	Post,
	PostAggregates,
	PostView,
	Site
} from 'lemmy-js-client';

export type Software = 'lemmy' | 'piefed';

/* ------------------------------------------------------------------ *
 * PieFed alpha response shapes (as measured live, partial on purpose) *
 * ------------------------------------------------------------------ */

export interface AlphaPerson {
	id: number;
	user_name: string;
	title?: string;
	avatar?: string;
	banned: boolean;
	bot: boolean;
	deleted: boolean;
	published: string;
	updated?: string;
	actor_id: string;
	local: boolean;
	instance_id: number;
	matrix_user_id?: number;
	extra_fields?: unknown[];
}

export interface AlphaCommunity {
	id: number;
	name: string;
	title: string;
	description?: string;
	removed: boolean;
	deleted: boolean;
	nsfw: boolean;
	published: string;
	updated?: string;
	actor_id: string;
	local: boolean;
	icon?: string;
	banner?: string;
	hidden: boolean;
	instance_id: number;
	restricted_to_mods: boolean;
	banned: boolean;
}

export interface AlphaPost {
	id: number;
	title: string;
	url?: string;
	body?: string;
	user_id: number;
	community_id: number;
	removed: boolean;
	locked: boolean;
	deleted: boolean;
	nsfw: boolean;
	published: string;
	updated?: string;
	thumbnail_url?: string;
	small_thumbnail_url?: string;
	ap_id: string;
	local: boolean;
	language_id: number;
	alt_text?: string;
	post_type?: string;
	sticky?: boolean;
	instance_sticky?: boolean;
}

export interface AlphaPostAggregates {
	post_id: number;
	comments: number;
	score: number;
	upvotes: number;
	downvotes: number;
	published: string;
	newest_comment_time: string;
	cross_posts?: number;
}

export interface AlphaPostView {
	post: AlphaPost;
	creator: AlphaPerson;
	community: AlphaCommunity;
	counts: AlphaPostAggregates;
	banned_from_community: boolean;
	creator_banned_from_community: boolean;
	creator_is_moderator: boolean;
	creator_is_admin: boolean;
	hidden: boolean;
	read: boolean;
	saved: boolean;
	subscribed: string;
	unread_comments: number;
	my_vote?: number;
	blurred?: boolean;
	filtered?: boolean;
}

export interface AlphaComment {
	id: number;
	user_id: number;
	post_id: number;
	body: string;
	removed: boolean;
	deleted: boolean;
	published: string;
	updated?: string;
	ap_id: string;
	local: boolean;
	path: string;
	distinguished: boolean;
	language_id: number;
}

export interface AlphaCommentView {
	comment: AlphaComment;
	creator: AlphaPerson;
	post: AlphaPost;
	community: AlphaCommunity;
	counts: {
		comment_id: number;
		score: number;
		upvotes: number;
		downvotes: number;
		published: string;
		child_count: number;
	};
	banned_from_community: boolean;
	creator_banned_from_community: boolean;
	creator_is_moderator: boolean;
	creator_is_admin: boolean;
	creator_blocked?: boolean;
	saved: boolean;
	subscribed: string;
	my_vote?: number;
}

export interface AlphaSite {
	actor_id: string;
	name: string;
	sidebar?: string;
	sidebar_md?: string;
	description?: string;
	icon?: string;
	published?: string;
	user_count?: number;
	registration_mode?: string;
	require_email_verification?: boolean;
	enable_downvotes?: boolean;
	captcha_enabled?: boolean;
	all_languages?: { id: number; code: string; name: string }[];
}

export interface AlphaSiteResponse {
	admins: { person: AlphaPerson; counts: unknown; is_admin: boolean }[];
	site: AlphaSite;
	version: string;
}

/* ------------------------------------------------------------------ *
 * Mappers: alpha shape -> lemmy-js-client shape                       *
 * ------------------------------------------------------------------ */

export function mapPerson(p: AlphaPerson): Person {
	return {
		id: p.id,
		name: p.user_name, // alpha: user_name -> lemmy: name
		display_name: p.title,
		avatar: p.avatar,
		banned: p.banned,
		bot_account: p.bot,
		deleted: p.deleted,
		published: p.published,
		updated: p.updated,
		actor_id: p.actor_id,
		local: p.local,
		instance_id: p.instance_id,
		matrix_user_id: p.matrix_user_id ? String(p.matrix_user_id) : undefined
	};
}

export function mapCommunity(c: AlphaCommunity): Community {
	return {
		id: c.id,
		name: c.name,
		title: c.title,
		description: c.description,
		removed: c.removed,
		deleted: c.deleted,
		nsfw: c.nsfw,
		published: c.published,
		updated: c.updated,
		actor_id: c.actor_id,
		local: c.local,
		icon: c.icon,
		banner: c.banner,
		hidden: c.hidden,
		instance_id: c.instance_id,
		posting_restricted_to_mods: c.restricted_to_mods,
		visibility: 'Public'
	};
}

export function mapPost(p: AlphaPost): Post {
	return {
		id: p.id,
		name: p.title, // alpha: title -> lemmy: name
		url: p.url,
		body: p.body,
		creator_id: p.user_id, // alpha: user_id -> lemmy: creator_id
		community_id: p.community_id,
		removed: p.removed,
		locked: p.locked,
		deleted: p.deleted,
		nsfw: p.nsfw,
		published: p.published,
		updated: p.updated,
		thumbnail_url: p.thumbnail_url ?? p.small_thumbnail_url,
		ap_id: p.ap_id,
		local: p.local,
		language_id: p.language_id,
		alt_text: p.alt_text,
		featured_community: p.instance_sticky ?? false,
		featured_local: p.sticky ?? false
	};
}

export function mapPostView(v: AlphaPostView): PostView {
	const counts: PostAggregates = {
		post_id: v.counts.post_id,
		comments: v.counts.comments,
		score: v.counts.score,
		upvotes: v.counts.upvotes,
		downvotes: v.counts.downvotes,
		published: v.counts.published,
		newest_comment_time: v.counts.newest_comment_time
	};
	return {
		post: mapPost(v.post),
		creator: mapPerson(v.creator),
		community: mapCommunity(v.community),
		counts,
		banned_from_community: v.banned_from_community,
		creator_banned_from_community: v.creator_banned_from_community,
		creator_is_moderator: v.creator_is_moderator,
		creator_is_admin: v.creator_is_admin,
		creator_blocked: false, // not exposed by alpha
		hidden: v.hidden,
		read: v.read,
		saved: v.saved,
		subscribed: v.subscribed as PostView['subscribed'],
		unread_comments: v.unread_comments,
		my_vote: v.my_vote
	};
}

export function mapComment(c: AlphaComment): Comment {
	return {
		id: c.id,
		creator_id: c.user_id, // alpha: user_id -> lemmy: creator_id
		post_id: c.post_id,
		content: c.body, // alpha: body -> lemmy: content
		removed: c.removed,
		deleted: c.deleted,
		published: c.published,
		updated: c.updated,
		ap_id: c.ap_id,
		local: c.local,
		path: c.path,
		distinguished: c.distinguished,
		language_id: c.language_id
	};
}

export function mapCommentCounts(c: AlphaCommentView['counts']): CommentAggregates {
	return {
		comment_id: c.comment_id,
		score: c.score,
		upvotes: c.upvotes,
		downvotes: c.downvotes,
		published: c.published,
		child_count: c.child_count
	};
}

export function mapCommentView(v: AlphaCommentView): CommentView {
	const comment = mapComment(v.comment);
	const counts = mapCommentCounts(v.counts);
	return {
		comment,
		creator: mapPerson(v.creator),
		post: mapPost(v.post),
		community: mapCommunity(v.community),
		counts,
		banned_from_community: v.banned_from_community,
		creator_banned_from_community: v.creator_banned_from_community,
		creator_is_moderator: v.creator_is_moderator,
		creator_is_admin: v.creator_is_admin,
		creator_blocked: v.creator_blocked ?? false,
		saved: v.saved,
		subscribed: v.subscribed as CommentView['subscribed'],
		my_vote: v.my_vote
	};
}

/** Builds a Lemmy-shaped GetSiteResponse from the alpha site response. */
export function mapSite(res: AlphaSiteResponse): GetSiteResponse {
	const now = new Date().toISOString();
	const site: Site = {
		id: 1,
		name: res.site.name,
		sidebar: res.site.sidebar_md ?? res.site.sidebar,
		description: res.site.description,
		icon: res.site.icon,
		published: res.site.published ?? now,
		actor_id: res.site.actor_id,
		last_refreshed_at: now,
		inbox_url: `${res.site.actor_id}/inbox`,
		public_key: '',
		instance_id: 1
	};
	return {
		site_view: {
			site,
			local_site: {
				id: 1,
				site_id: 1,
				site_setup: true,
				enable_downvotes: res.site.enable_downvotes ?? true,
				enable_nsfw: true,
				community_creation_admin_only: false,
				require_email_verification: res.site.require_email_verification ?? false,
				private_instance: false,
				default_theme: 'browser',
				default_post_listing_type: 'All',
				hide_modlog_mod_names: false,
				application_email_admins: false,
				actor_name_max_length: 20,
				federation_enabled: true,
				captcha_enabled: res.site.captcha_enabled ?? false,
				captcha_difficulty: 'medium',
				published: now,
				registration_mode: (res.site.registration_mode as 'RequireApplication') ?? 'Open',
				reports_email_admins: false,
				federation_signed_fetch: false,
				default_post_listing_mode: 'Card',
				default_sort_type: 'Active'
			},
			local_site_rate_limit: {
				local_site_id: 1,
				message: 180,
				message_per_second: 2,
				post: 6,
				post_per_second: 1,
				register: 3,
				register_per_second: 1,
				image: 6,
				image_per_second: 1,
				comment: 6,
				comment_per_second: 1,
				search: 60,
				search_per_second: 5,
				import_user_settings: 3,
				import_user_settings_per_second: 1,
				published: now,
				updated: now
			},
			counts: {
				site_id: 1,
				users: res.site.user_count ?? 0,
				posts: 0,
				comments: 0,
				communities: 0,
				users_active_day: 0,
				users_active_week: 0,
				users_active_month: 0,
				users_active_half_year: 0
			}
		},
		admins: res.admins.map((a) => ({
			person: mapPerson(a.person),
			counts: {
				person_id: a.person.id,
				comment_count: 0,
				post_count: 0
			},
			is_admin: a.is_admin
		})),
		version: res.version,
		all_languages: (res.site.all_languages ?? []).map((l) => ({ id: l.id, code: l.code, name: l.name })),
		// alpha has no site-level discussion_languages — offer all languages,
		// otherwise the app's language selector renders empty
		discussion_languages: (res.site.all_languages ?? []).map((l) => l.id),
		taglines: [],
		custom_emojis: [],
		blocked_urls: []
	};
}

/* ------------------------------------------------------------------ *
 * Detection + client                                                  *
 * ------------------------------------------------------------------ */

const detectionCache = new Map<string, Promise<Software>>();

/**
 * Detects the backend software of an instance. PieFed answers on
 * /api/alpha/site, Lemmy does not. Defaults to 'lemmy' on any error, so
 * existing instances keep working untouched.
 */
export function detectSoftware(baseUrl: string): Promise<Software> {
	const base = baseUrl.replace(/\/+$/, '');
	const cached = detectionCache.get(base);
	if (cached) {
		return cached;
	}
	const promise = (async (): Promise<Software> => {
		try {
			const res = await fetch(`${base}/api/alpha/site`, { signal: AbortSignal.timeout(8000) });
			if (res.ok) {
				return 'piefed';
			}
		} catch {
			// fall through to lemmy
		}
		return 'lemmy';
	})();
	detectionCache.set(base, promise);
	return promise;
}

export interface PiefedLoginResponse {
	jwt: string;
}

/**
 * Minimal PieFed client for the PoC: login + read-only site/posts/comments,
 * returning lemmy-js-client-shaped data. Auth uses the same
 * `Authorization: Bearer <jwt>` scheme as Lemmy (per PieFed's OpenAPI spec).
 */
export class PiefedClient {
	private jwt: string | undefined;

	constructor(private baseUrl: string) {
		this.baseUrl = baseUrl.replace(/\/+$/, '');
	}

	private async request<T>(path: string, init?: RequestInit): Promise<T> {
		const headers: Record<string, string> = {
			'Content-Type': 'application/json',
			...(init?.headers as Record<string, string>)
		};
		if (this.jwt) {
			headers['Authorization'] = `Bearer ${this.jwt}`;
		}
		const res = await fetch(`${this.baseUrl}/api/alpha${path}`, { ...init, headers });
		if (!res.ok) {
			throw new Error(`piefed ${path}: HTTP ${res.status}`);
		}
		return (await res.json()) as T;
	}

	async login(username: string, password: string): Promise<PiefedLoginResponse> {
		const res = await this.request<PiefedLoginResponse>('/user/login', {
			method: 'POST',
			body: JSON.stringify({ username, password })
		});
		this.jwt = res.jwt;
		return res;
	}

	setJwt(jwt: string | undefined) {
		this.jwt = jwt;
	}

	async getSite(): Promise<GetSiteResponse> {
		return mapSite(await this.request<AlphaSiteResponse>('/site'));
	}

	async getPosts(form: {
		limit?: number;
		page?: number;
		sort?: string;
		type_?: string;
		community_name?: string;
		saved_only?: boolean;
		liked_only?: boolean;
	}): Promise<GetPostsResponse> {
		const params = new URLSearchParams();
		if (form.limit) params.set('limit', String(form.limit));
		if (form.page) params.set('page', String(form.page));
		if (form.sort) params.set('sort', form.sort);
		if (form.type_) params.set('type_', form.type_);
		if (form.community_name) params.set('community_name', form.community_name);
		if (form.saved_only !== undefined) params.set('saved_only', String(form.saved_only));
		if (form.liked_only !== undefined) params.set('liked_only', String(form.liked_only));
		const res = await this.request<{ posts: AlphaPostView[]; next_page?: string }>(`/post/list?${params.toString()}`);
		return {
			posts: res.posts.map(mapPostView),
			next_page: res.next_page
		};
	}

	async getComments(form: {
		limit?: number;
		page?: number;
		post_id?: number;
		parent_id?: number;
		sort?: string;
		type_?: string;
		max_depth?: number;
		depth_first?: boolean;
	}): Promise<GetCommentsResponse> {
		const params = new URLSearchParams();
		if (form.limit) params.set('limit', String(form.limit));
		if (form.page) params.set('page', String(form.page));
		if (form.post_id) params.set('post_id', String(form.post_id));
		if (form.parent_id) params.set('parent_id', String(form.parent_id));
		if (form.sort) params.set('sort', form.sort);
		if (form.type_) params.set('type_', form.type_);
		if (form.max_depth !== undefined) params.set('max_depth', String(form.max_depth));
		if (form.depth_first !== undefined) params.set('depth_first', String(form.depth_first));
		const res = await this.request<{ comments: AlphaCommentView[] }>(`/comment/list?${params.toString()}`);
		return { comments: res.comments.map(mapCommentView) };
	}

	/** Raw alpha single-comment response (adapter maps it to Lemmy shapes). */
	async getComment(id: number): Promise<AlphaCommentResponse> {
		return this.request<AlphaCommentResponse>(`/comment?id=${id}`);
	}

	/** Raw alpha single-post response (adapter maps it to Lemmy shapes). */
	async getPost(id: number): Promise<AlphaPostResponse> {
		return this.request<AlphaPostResponse>(`/post?id=${id}`);
	}

	/** Raw alpha community response. */
	async getCommunity(form: { id?: number; name?: string }): Promise<AlphaCommunityResponse> {
		const params = new URLSearchParams();
		if (form.id) params.set('id', String(form.id));
		if (form.name) params.set('name', form.name);
		return this.request<AlphaCommunityResponse>(`/community?${params.toString()}`);
	}

	/** Raw alpha person details (person_id works reliably; username is flaky). */
	async getPersonDetails(form: {
		username?: string;
		person_id?: number;
		limit?: number;
		page?: number;
		sort?: string;
		saved_only?: boolean;
	}): Promise<AlphaPersonDetailsResponse> {
		const params = new URLSearchParams();
		if (form.person_id) params.set('person_id', String(form.person_id));
		if (form.username) params.set('username', form.username);
		if (form.limit) params.set('limit', String(form.limit));
		if (form.page) params.set('page', String(form.page));
		if (form.sort) params.set('sort', form.sort);
		if (form.saved_only !== undefined) params.set('saved_only', String(form.saved_only));
		params.set('include_content', 'true');
		return this.request<AlphaPersonDetailsResponse>(`/user?${params.toString()}`);
	}

	/** Current user (for my_user in the site response). */
	async getMyUser(): Promise<AlphaMyUserResponse> {
		return this.request<AlphaMyUserResponse>('/user/me');
	}

	async getUnreadCount(): Promise<GetUnreadCountResponse> {
		const res = await this.request<{ replies: number; mentions: number; private_messages: number }>(
			'/user/unread_count'
		);
		return {
			replies: res.replies ?? 0,
			mentions: res.mentions ?? 0,
			private_messages: res.private_messages ?? 0
		};
	}

	/** Raw alpha vote/like response (post). */
	async likePost(form: { post_id: number; score: number }): Promise<AlphaPostResponse> {
		return this.request<AlphaPostResponse>('/post/like', {
			method: 'POST',
			body: JSON.stringify({ post_id: form.post_id, score: form.score })
		});
	}

	/** Raw alpha vote/like response (comment). */
	async likeComment(form: { comment_id: number; score: number }): Promise<AlphaCommentResponse> {
		return this.request<AlphaCommentResponse>('/comment/like', {
			method: 'POST',
			body: JSON.stringify({ comment_id: form.comment_id, score: form.score })
		});
	}

	/** Raw alpha create-comment response. */
	async createComment(form: {
		content: string;
		post_id: number;
		parent_id?: number;
		language_id?: number;
	}): Promise<AlphaCommentResponse> {
		return this.request<AlphaCommentResponse>('/comment', {
			method: 'POST',
			body: JSON.stringify({
				body: form.content, // lemmy: content -> alpha: body
				post_id: form.post_id,
				parent_id: form.parent_id,
				language_id: form.language_id
			})
		});
	}

	async savePost(form: { post_id: number; save: boolean }): Promise<AlphaPostResponse> {
		return this.request<AlphaPostResponse>('/post/save', {
			method: 'PUT',
			body: JSON.stringify(form)
		});
	}

	async saveComment(form: { comment_id: number; save: boolean }): Promise<AlphaCommentResponse> {
		return this.request<AlphaCommentResponse>('/comment/save', {
			method: 'PUT',
			body: JSON.stringify(form)
		});
	}

	/** Batch mark-as-read — powers scroll-read on PieFed too. */
	async markPostAsRead(form: { post_ids: number[]; read: boolean }): Promise<SuccessResponse> {
		return this.request<SuccessResponse>('/post/mark_as_read', {
			method: 'POST',
			body: JSON.stringify(form)
		});
	}

	/** Mark a reply (and, on PieFed, a mention) as read/unread. */
	async markCommentReplyAsRead(form: { comment_reply_id: number; read: boolean }): Promise<AlphaCommentReplyResponse> {
		return this.request<AlphaCommentReplyResponse>('/comment/mark_as_read', {
			method: 'POST',
			body: JSON.stringify(form)
		});
	}

	// PieFed exposes mentions as comment replies and has no separate
	// /user/mention/mark_as_read endpoint (the alpha route is explicitly
	// unimplemented), so use the comment-reply endpoint with the same id.
	async markPersonMentionAsRead(form: {
		person_mention_id: number;
		read: boolean;
	}): Promise<AlphaCommentReplyResponse> {
		return this.markCommentReplyAsRead({ comment_reply_id: form.person_mention_id, read: form.read });
	}

	async markPrivateMessageAsRead(form: {
		private_message_id: number;
		read: boolean;
	}): Promise<AlphaPrivateMessageResponse> {
		return this.request<AlphaPrivateMessageResponse>('/private_message/mark_as_read', {
			method: 'POST',
			body: JSON.stringify(form)
		});
	}

	async markAllAsRead(): Promise<{ replies: unknown[] }> {
		return this.request<{ replies: unknown[] }>('/user/mark_all_as_read', { method: 'POST' });
	}

	async getReplies(form: {
		sort?: string;
		page?: number;
		limit?: number;
		unread_only?: boolean;
	}): Promise<AlphaRepliesResponse> {
		const params = new URLSearchParams();
		if (form.sort) params.set('sort', form.sort);
		if (form.page) params.set('page', String(form.page));
		if (form.limit) params.set('limit', String(form.limit));
		if (form.unread_only !== undefined) params.set('unread_only', String(form.unread_only));
		return this.request<AlphaRepliesResponse>(`/user/replies?${params.toString()}`);
	}

	async getPersonMentions(form: {
		sort?: string;
		page?: number;
		limit?: number;
		unread_only?: boolean;
	}): Promise<AlphaRepliesResponse> {
		const params = new URLSearchParams();
		if (form.sort) params.set('sort', form.sort);
		if (form.page) params.set('page', String(form.page));
		if (form.limit) params.set('limit', String(form.limit));
		if (form.unread_only !== undefined) params.set('unread_only', String(form.unread_only));
		// alpha returns mentions under the `replies` key
		return this.request<AlphaRepliesResponse>(`/user/mentions?${params.toString()}`);
	}

	async getPrivateMessages(form: {
		unread_only?: boolean;
		page?: number;
		limit?: number;
		creator_id?: number;
	}): Promise<AlphaPrivateMessagesResponse> {
		const params = new URLSearchParams();
		if (form.page) params.set('page', String(form.page));
		if (form.limit) params.set('limit', String(form.limit));
		if (form.unread_only !== undefined) params.set('unread_only', String(form.unread_only));
		if (form.creator_id) params.set('creator_id', String(form.creator_id));
		return this.request<AlphaPrivateMessagesResponse>(`/private_message/list?${params.toString()}`);
	}

	/** Raw alpha create-post response. */
	async createPost(form: {
		name: string;
		community_id: number;
		url?: string;
		body?: string;
		nsfw?: boolean;
		language_id?: number;
		alt_text?: string;
	}): Promise<AlphaPostResponse> {
		return this.request<AlphaPostResponse>('/post', {
			method: 'POST',
			body: JSON.stringify({
				title: form.name, // lemmy: name -> alpha: title
				community_id: form.community_id,
				url: form.url,
				body: form.body,
				nsfw: form.nsfw,
				language_id: form.language_id,
				alt_text: form.alt_text
			})
		});
	}

	/** Raw alpha search response. */
	async search(form: {
		q: string;
		type_?: string;
		sort?: string;
		listing_type?: string;
		page?: number;
		limit?: number;
		community_id?: number;
		community_name?: string;
	}): Promise<AlphaSearchResponse> {
		const params = new URLSearchParams();
		params.set('q', form.q);
		if (form.type_) params.set('type_', form.type_);
		if (form.sort) params.set('sort', form.sort);
		if (form.listing_type) params.set('listing_type', form.listing_type);
		if (form.page) params.set('page', String(form.page));
		if (form.limit) params.set('limit', String(form.limit));
		if (form.community_id) params.set('community_id', String(form.community_id));
		if (form.community_name) params.set('community_name', form.community_name);
		return this.request<AlphaSearchResponse>(`/search?${params.toString()}`);
	}

	/** Raw alpha edit-post response. */
	async editPost(form: {
		post_id: number;
		name?: string;
		url?: string;
		body?: string;
		nsfw?: boolean;
		language_id?: number;
		alt_text?: string;
	}): Promise<AlphaPostResponse> {
		return this.request<AlphaPostResponse>('/post', {
			method: 'PUT',
			body: JSON.stringify({
				post_id: form.post_id,
				title: form.name, // lemmy: name -> alpha: title
				url: form.url,
				body: form.body,
				nsfw: form.nsfw,
				language_id: form.language_id,
				alt_text: form.alt_text
			})
		});
	}

	/** Raw alpha edit-comment response. */
	async editComment(form: {
		comment_id: number;
		content: string;
		language_id?: number;
	}): Promise<AlphaCommentResponse> {
		return this.request<AlphaCommentResponse>('/comment', {
			method: 'PUT',
			body: JSON.stringify({
				comment_id: form.comment_id,
				body: form.content, // lemmy: content -> alpha: body
				language_id: form.language_id
			})
		});
	}
}

/* raw alpha response types used by the LemmyHttp adapter */
export interface AlphaCommunityViewRaw {
	community: AlphaCommunity;
	subscribed: string;
	blocked: boolean;
	counts: Record<string, number | string | undefined>;
}

export interface AlphaPostResponse {
	post_view: AlphaPostView;
	community_view: AlphaCommunityViewRaw;
	moderators: unknown[];
	cross_posts: AlphaPostView[];
}

export interface AlphaCommunityResponse {
	community_view: AlphaCommunityViewRaw;
	moderators: unknown[];
	discussion_languages: number[];
}

export interface AlphaPersonViewRaw {
	person: AlphaPerson & { about?: string };
	counts: { post_count?: number; comment_count?: number };
	is_admin: boolean;
}

export interface AlphaPersonDetailsResponse {
	person_view: AlphaPersonViewRaw;
	posts: AlphaPostView[];
	comments: AlphaCommentView[];
	moderates: unknown[];
}

export interface AlphaMyUserResponse {
	local_user_view?: {
		local_user?: Record<string, unknown> & { id?: number; user_id?: number; person_id?: number };
		person?: AlphaPerson;
		counts?: { post_count?: number; comment_count?: number };
	};
	follows?: unknown[];
	moderates?: unknown[];
	community_blocks?: unknown[];
	instance_blocks?: unknown[];
	person_blocks?: unknown[];
	discussion_languages?: unknown[];
}

export interface AlphaCommentResponse {
	comment_view: AlphaCommentView;
	recipient_ids?: number[];
}

export interface AlphaCommentReplyResponse {
	comment_reply_view: AlphaCommentReplyView;
}

export interface AlphaPrivateMessageResponse {
	private_message_view: AlphaPrivateMessageView;
}

export interface AlphaCommentReplyView {
	comment_reply?: { id: number; comment_id: number; recipient_id: number; read: boolean; published: string };
	person_mention?: { id: number; comment_id: number; recipient_id: number; read: boolean; published: string };
	comment: AlphaComment;
	creator: AlphaPerson;
	post: AlphaPost;
	community: AlphaCommunity;
	recipient: AlphaPerson;
	counts: AlphaCommentView['counts'];
	creator_banned_from_community?: boolean;
	banned_from_community?: boolean;
	creator_is_moderator?: boolean;
	creator_is_admin?: boolean;
	creator_blocked?: boolean;
	saved?: boolean;
	subscribed?: string;
	my_vote?: number;
}

export interface AlphaRepliesResponse {
	replies: AlphaCommentReplyView[];
	next_page?: string;
}

export interface AlphaPrivateMessageView {
	private_message: {
		id: number;
		creator_id: number;
		recipient_id: number;
		content: string;
		deleted: boolean;
		read: boolean;
		published: string;
		updated?: string;
		ap_id: string;
		local: boolean;
	};
	creator: AlphaPerson;
	recipient: AlphaPerson;
	conversation_id?: number;
}

export interface AlphaPrivateMessagesResponse {
	private_messages: AlphaPrivateMessageView[];
}

export interface AlphaSearchResponse {
	type_?: string;
	posts?: AlphaPostView[];
	comments?: AlphaCommentView[];
	communities?: AlphaCommunityViewRaw[];
	users?: AlphaPersonViewRaw[];
}
