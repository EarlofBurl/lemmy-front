/**
 * PieFed Alpha mapping layer used by the multi-backend preview.
 *
 * PieFed intentionally does not implement the Lemmy API: only /api/v3/site
 * exists on the v3 path, everything else 404s. The real API lives under
 * /api/alpha/* with similar-but-different response shapes. This module maps
 * that API into the lemmy-js-client shapes the existing UI consumes.
 * Validated software detection lives in detect.ts; unsupported methods fail
 * explicitly instead of silently falling back to another backend.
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
	SaveUserSettings,
	Site
} from 'lemmy-js-client';
import { detectInstanceSoftware } from './detect';
import { ALPHA_DEFAULT_SORTS, ALPHA_POST_LIST_SORTS } from './capabilities';
import type { Software } from './types';

export type { Software } from './types';
export { ALPHA_POST_LIST_SORTS } from './capabilities';

/**
 * Error thrown for failed alpha requests. Carries the HTTP status (0 for
 * network failures), the PieFed error code (when available) and the alpha path.
 * The message keeps the HTTP status text and any server-provided detail so
 * logs stay useful; JSON and plain-text error bodies are both parsed safely.
 */
export class PiefedApiError extends Error {
	readonly status: number;
	readonly statusText: string;
	readonly code?: string;
	readonly path: string;

	constructor(opts: { status: number; statusText?: string; code?: string; path: string; detail?: string }) {
		const http =
			opts.status > 0 ? `HTTP ${opts.status}${opts.statusText ? ` ${opts.statusText}` : ''}` : 'network error';
		const code = opts.code ? ` [${opts.code}]` : '';
		const detail = opts.detail ? `: ${opts.detail}` : '';
		super(`piefed ${opts.path}: ${http}${code}${detail}`);
		this.name = 'PiefedApiError';
		this.status = opts.status;
		this.statusText = opts.statusText ?? '';
		this.code = opts.code;
		this.path = opts.path;
	}
}

/* ------------------------------------------------------------------ *
 * PieFed alpha response shapes (as measured live, partial on purpose) *
 * ------------------------------------------------------------------ */

export interface AlphaPerson {
	id: number;
	user_name: string;
	title?: string;
	avatar?: string;
	banner?: string;
	banned: boolean;
	bot: boolean;
	deleted: boolean;
	published: string;
	updated?: string;
	actor_id: string;
	local: boolean;
	instance_id: number;
	matrix_user_id?: string | number;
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
	my_user?: AlphaMyUserResponse;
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
		banner: p.banner,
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

/** Backwards-compatible name-only view of the validated detection. */
export async function detectSoftware(baseUrl: string): Promise<Software> {
	return (await detectInstanceSoftware(baseUrl)).software;
}

export interface PiefedLoginResponse {
	jwt: string;
}

const ALPHA_POST_LIST_SORT_SET: ReadonlySet<string> = new Set(ALPHA_POST_LIST_SORTS);

/** Normalize Lemmy sort values to the alpha /post/list enum. */
export function normalizePostListSort(sort?: string): string | undefined {
	if (!sort) {
		return undefined;
	}
	if (ALPHA_POST_LIST_SORT_SET.has(sort)) {
		return sort;
	}
	if (sort.startsWith('Top')) {
		return 'TopAll';
	}
	// MostComments/NewComments/Controversial have no alpha post/list equivalent.
	return 'Hot';
}

/**
 * Sort values accepted by alpha GET /community/list (OpenAPI enum). Lemmy's
 * SortType contains many values PieFed rejects with HTTP 400, so
 * listCommunities normalizes through normalizeCommunityListSort.
 */
export const ALPHA_COMMUNITY_LIST_SORTS = [
	'Hot',
	'Top',
	'New',
	'Old',
	'Active',
	'TopAll',
	'TopPosts',
	'TopSubscribers',
	'NewFederated',
	'OldFederated'
] as const;

const ALPHA_COMMUNITY_LIST_SORT_SET: ReadonlySet<string> = new Set(ALPHA_COMMUNITY_LIST_SORTS);

/**
 * Maps a Lemmy sort value onto the alpha /community/list enum.
 * UNCERTAIN mapping (the spec gives no guidance, verified only against the
 * enum): time-filtered Tops (TopDay, TopWeek, TopHour, …) collapse to
 * 'TopAll'; ranking sorts without an alpha equivalent (MostComments,
 * NewComments, Controversial, Scaled, …) fall back to 'Hot'. Values already
 * in the alpha enum pass through unchanged.
 */
export function normalizeCommunityListSort(sort?: string): string | undefined {
	if (!sort) {
		return undefined;
	}
	if (ALPHA_COMMUNITY_LIST_SORT_SET.has(sort)) {
		return sort;
	}
	if (sort.startsWith('Top')) {
		return 'TopAll';
	}
	return 'Hot';
}

const ALPHA_DEFAULT_SORT_SET: ReadonlySet<string> = new Set(ALPHA_DEFAULT_SORTS);

/**
 * Maps a Lemmy default_sort_type onto the alpha save_user_settings enum
 * (ALPHA_DEFAULT_SORTS). UNCERTAIN mapping (spec gives only the enum):
 * unsupported Top* values (TopDay, TopWeek, TopAll, …) collapse to 'Top';
 * other unsupported values (MostComments, NewComments, Controversial, …)
 * fall back to 'Hot'. Note: 'Scaled' IS supported here, unlike /community/list.
 */
export function normalizeDefaultSortType(sort?: string): string | undefined {
	if (!sort) {
		return undefined;
	}
	if (ALPHA_DEFAULT_SORT_SET.has(sort)) {
		return sort;
	}
	if (sort.startsWith('Top')) {
		return 'Top';
	}
	return 'Hot';
}

/** Alpha visibility enum (bot_visibility / nsfw_visibility). */
export type AlphaVisibility = 'Show' | 'Blur' | 'Hide' | 'Transparent';

/**
 * Alpha PUT /user/save_user_settings body (UserSaveSettingsRequest subset).
 * Only the fields this client maps are declared; everything else is omitted.
 */
export interface AlphaSaveUserSettingsRequest {
	display_name?: string | null;
	bio?: string;
	matrix_user_id?: string | null;
	avatar?: string | null;
	cover?: string | null;
	bot?: boolean;
	bot_visibility?: AlphaVisibility;
	email_unread?: boolean;
	show_nsfw?: boolean;
	nsfw_visibility?: AlphaVisibility;
	default_sort_type?: string;
}

/** Alpha PUT /user/save_user_settings response ({my_user}). */
export interface AlphaSaveUserSettingsResponse {
	my_user?: AlphaMyUserResponse;
}

/**
 * Maps a Lemmy SaveUserSettings form onto the alpha save_user_settings body.
 *
 * Intentional omissions (pinned by tests):
 * - show_read_posts: the app implements hide-read as a LOCAL feed-only
 *   filter; the alpha flag would hide read posts globally on the server,
 *   so it is never sent even when the Lemmy form contains it.
 * - email, default_listing_type, discussion_languages, show_avatars,
 *   show_scores and all other Lemmy-only fields have no alpha equivalent.
 *
 * Nullable fields (display_name, matrix_user_id, avatar, banner->cover):
 * empty string maps to null (alpha removes the value), undefined is omitted.
 * bio is different: an empty string clears the bio and stays ''.
 */
export function buildAlphaSaveUserSettingsBody(form: SaveUserSettings): AlphaSaveUserSettingsRequest {
	const body: AlphaSaveUserSettingsRequest = {};
	if (form.display_name !== undefined) {
		body.display_name = form.display_name === '' ? null : form.display_name;
	}
	if (form.bio !== undefined) {
		body.bio = form.bio; // empty string is meaningful: it clears the bio
	}
	if (form.matrix_user_id !== undefined) {
		body.matrix_user_id = form.matrix_user_id === '' ? null : form.matrix_user_id;
	}
	if (form.avatar !== undefined) {
		body.avatar = form.avatar === '' ? null : form.avatar;
	}
	if (form.banner !== undefined) {
		body.cover = form.banner === '' ? null : form.banner; // lemmy: banner -> alpha: cover
	}
	if (form.bot_account !== undefined) {
		body.bot = form.bot_account; // lemmy: bot_account -> alpha: bot
	}
	if (form.show_bot_accounts !== undefined) {
		body.bot_visibility = form.show_bot_accounts ? 'Show' : 'Hide';
	}
	if (form.send_notifications_to_email !== undefined) {
		body.email_unread = form.send_notifications_to_email;
	}
	if (form.show_nsfw !== undefined) {
		body.show_nsfw = form.show_nsfw;
	}
	if (form.blur_nsfw !== undefined && form.show_nsfw !== false) {
		// alpha nsfw_visibility OVERRIDES show_nsfw server-side; when
		// show_nsfw is false the visibility is omitted so the server-side
		// show_nsfw=false fallback hides NSFW instead of being overridden.
		body.nsfw_visibility = form.blur_nsfw ? 'Blur' : 'Show';
	}
	const sort = normalizeDefaultSortType(form.default_sort_type);
	if (sort) {
		body.default_sort_type = sort;
	}
	return body;
}

/**
 * Minimal PieFed client for the PoC: login + read-only site/posts/comments,
 * returning lemmy-js-client-shaped data. Auth uses the same
 * `Authorization: Bearer <jwt>` scheme as Lemmy (per PieFed's OpenAPI spec).
 */
export class PiefedClient {
	private jwt: string | undefined;

	/**
	 * Invoked when the API reports an expired/invalid session (HTTP 401 or
	 * error code `not_logged_in`), before the PiefedApiError is thrown.
	 * Wired up by the adapter via createPiefedLemmyHttp's third argument.
	 */
	onExpire?: (error: PiefedApiError) => void;

	constructor(private baseUrl: string) {
		this.baseUrl = baseUrl.replace(/\/+$/, '');
	}

	private authHeader(): Record<string, string> {
		return this.jwt ? { Authorization: `Bearer ${this.jwt}` } : {};
	}

	/** Shared fetch + error handling for all alpha calls. */
	private async fetchAlpha<T>(path: string, init: RequestInit): Promise<T> {
		let res: Response;
		try {
			res = await fetch(`${this.baseUrl}/api/alpha${path}`, init);
		} catch (cause) {
			throw new PiefedApiError({
				status: 0,
				code: 'network_error',
				path,
				detail: cause instanceof Error ? cause.message : String(cause)
			});
		}
		if (!res.ok) {
			const error = await this.toApiError(res, path);
			if (error.status === 401 || error.code === 'not_logged_in') {
				this.onExpire?.(error);
			}
			throw error;
		}
		return (await res.json()) as T;
	}

	/**
	 * Builds a PiefedApiError from a failed response. The body may be JSON
	 * ({code, status, message} per the alpha spec, or {error}/{message}) or
	 * plain text; both are handled without throwing.
	 */
	private async toApiError(res: Response, path: string): Promise<PiefedApiError> {
		let code: string | undefined;
		let detail: string | undefined;
		let raw = '';
		try {
			raw = await res.text();
		} catch {
			raw = '';
		}
		if (raw) {
			let body: Record<string, unknown> | undefined;
			try {
				const parsed: unknown = JSON.parse(raw);
				if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
					body = parsed as Record<string, unknown>;
				}
			} catch {
				// not JSON — keep the raw text as detail below
			}
			if (body) {
				// alpha spec: {code: integer, status: string (error name), message: string};
				// accept string codes under any of the common keys
				if (typeof body.code === 'string' && body.code) code = body.code;
				else if (typeof body.status === 'string' && body.status) code = body.status;
				else if (typeof body.error === 'string' && body.error) code = body.error;
				else if (typeof body.code === 'number') code = String(body.code);
				if (typeof body.message === 'string' && body.message) detail = body.message;
				else if (typeof body.error === 'string' && body.error !== code) detail = body.error;
			} else {
				detail = raw.length > 200 ? `${raw.slice(0, 200)}…` : raw;
			}
		}
		return new PiefedApiError({ status: res.status, statusText: res.statusText, code, path, detail });
	}

	private async request<T>(path: string, init?: RequestInit): Promise<T> {
		const headers: Record<string, string> = {
			'Content-Type': 'application/json',
			...(init?.headers as Record<string, string>)
		};
		if (this.jwt) {
			headers['Authorization'] = `Bearer ${this.jwt}`;
		}
		return this.fetchAlpha<T>(path, { ...init, headers });
	}

	/**
	 * Multipart POST. Deliberately sets no Content-Type header so the
	 * browser can generate the multipart boundary itself.
	 */
	private async requestForm<T>(path: string, formData: FormData): Promise<T> {
		return this.fetchAlpha<T>(path, {
			method: 'POST',
			headers: this.authHeader(),
			body: formData
		});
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

	async getAlphaSite(): Promise<AlphaSiteResponse> {
		return this.request<AlphaSiteResponse>('/site');
	}

	async getSite(): Promise<GetSiteResponse> {
		return mapSite(await this.getAlphaSite());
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
		const sort = normalizePostListSort(form.sort);
		if (sort) params.set('sort', sort);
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
		// creator_id exists in Lemmy's form but not in alpha private_message/list.
		// Keep accepting the shared form without emitting an unsupported param.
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

	/* ---------------------------------------------------------------- *
	 * Phase-1 core (verified against the alpha 1.9 OpenAPI specs)      *
	 * ---------------------------------------------------------------- */

	/** Follow/unfollow a community. Alpha form matches Lemmy's FollowCommunity. */
	async followCommunity(form: { community_id: number; follow: boolean }): Promise<AlphaCommunityActionResponse> {
		return this.request<AlphaCommunityActionResponse>('/community/follow', {
			method: 'POST',
			body: JSON.stringify(form)
		});
	}

	/**
	 * List communities. `sort` is normalized onto the alpha enum via
	 * normalizeCommunityListSort — unsupported Lemmy sorts would 400.
	 */
	async listCommunities(form: {
		type_?: string;
		sort?: string;
		show_nsfw?: boolean;
		page?: number;
		limit?: number;
	}): Promise<AlphaListCommunitiesResponse> {
		const params = new URLSearchParams();
		if (form.type_) params.set('type_', form.type_);
		const sort = normalizeCommunityListSort(form.sort);
		if (sort) params.set('sort', sort);
		if (form.show_nsfw !== undefined) params.set('show_nsfw', String(form.show_nsfw));
		if (form.page) params.set('page', String(form.page));
		if (form.limit) params.set('limit', String(form.limit));
		return this.request<AlphaListCommunitiesResponse>(`/community/list?${params.toString()}`);
	}

	/** Fetch linked/allowed/blocked instances. Alpha items have no federation_state. */
	async getFederatedInstances(): Promise<AlphaFederatedInstancesResponse> {
		return this.request<AlphaFederatedInstancesResponse>('/federated_instances');
	}

	/** Metadata (title/description/image) for a URL. Alpha has no content_type. */
	async getSiteMetadata(form: { url: string }): Promise<AlphaSiteMetadataResponse> {
		const params = new URLSearchParams();
		params.set('url', form.url);
		return this.request<AlphaSiteMetadataResponse>(`/post/site_metadata?${params.toString()}`);
	}

	/**
	 * Upload an image. Alpha expects multipart field `file` (not pictrs'
	 * `images[]`) and answers `{url}` — no delete_token/delete_url exists.
	 */
	async uploadImage(form: { image: File | Blob }): Promise<AlphaImageUploadResponse> {
		const data = new FormData();
		// File keeps its name; a plain Blob gets a placeholder filename
		data.append('file', form.image, (form.image as File).name ?? 'upload.jpg');
		return this.requestForm<AlphaImageUploadResponse>('/upload/image', data);
	}

	/** Block/unblock a person. Alpha form matches Lemmy's BlockPerson. */
	async blockPerson(form: { person_id: number; block: boolean }): Promise<AlphaBlockPersonResponse> {
		return this.request<AlphaBlockPersonResponse>('/user/block', {
			method: 'POST',
			body: JSON.stringify(form)
		});
	}

	/** Block/unblock a community. Alpha form matches Lemmy's BlockCommunity. */
	async blockCommunity(form: { community_id: number; block: boolean }): Promise<AlphaBlockCommunityResponse> {
		return this.request<AlphaBlockCommunityResponse>('/community/block', {
			method: 'POST',
			body: JSON.stringify(form)
		});
	}

	/** Block/unblock an instance by id. Alpha answers only `{blocked}`. */
	async blockInstance(form: { instance_id: number; block: boolean }): Promise<AlphaBlockInstanceResponse> {
		return this.request<AlphaBlockInstanceResponse>('/site/block', {
			method: 'POST',
			body: JSON.stringify(form)
		});
	}

	/** Delete/restore a post. Alpha form matches Lemmy's DeletePost. */
	async deletePost(form: { post_id: number; deleted: boolean }): Promise<AlphaPostDeleteResponse> {
		return this.request<AlphaPostDeleteResponse>('/post/delete', {
			method: 'POST',
			body: JSON.stringify(form)
		});
	}

	/** Delete/restore a comment. Alpha omits recipient_ids (Lemmy requires them). */
	async deleteComment(form: { comment_id: number; deleted: boolean }): Promise<AlphaCommentResponse> {
		return this.request<AlphaCommentResponse>('/comment/delete', {
			method: 'POST',
			body: JSON.stringify(form)
		});
	}

	/** Delete/restore a private message. Alpha form matches Lemmy's DeletePrivateMessage. */
	async deletePrivateMessage(form: {
		private_message_id: number;
		deleted: boolean;
	}): Promise<AlphaPrivateMessageResponse> {
		return this.request<AlphaPrivateMessageResponse>('/private_message/delete', {
			method: 'POST',
			body: JSON.stringify(form)
		});
	}

	/** Create a private message. Alpha form matches Lemmy's CreatePrivateMessage. */
	async createPrivateMessage(form: { content: string; recipient_id: number }): Promise<AlphaPrivateMessageResponse> {
		return this.request<AlphaPrivateMessageResponse>('/private_message', {
			method: 'POST',
			body: JSON.stringify(form)
		});
	}

	/** Edit a private message. Alpha form matches Lemmy's EditPrivateMessage (PUT). */
	async editPrivateMessage(form: {
		private_message_id: number;
		content: string;
	}): Promise<AlphaPrivateMessageResponse> {
		return this.request<AlphaPrivateMessageResponse>('/private_message', {
			method: 'PUT',
			body: JSON.stringify(form)
		});
	}

	/**
	 * Save user settings. The Lemmy form is mapped onto the alpha body by
	 * buildAlphaSaveUserSettingsBody — show_read_posts and other fields
	 * without an alpha equivalent are intentionally omitted. Alpha answers
	 * {my_user}; the adapter reduces that to a Lemmy SuccessResponse.
	 */
	async saveUserSettings(form: SaveUserSettings): Promise<AlphaSaveUserSettingsResponse> {
		return this.request<AlphaSaveUserSettingsResponse>('/user/save_user_settings', {
			method: 'PUT',
			body: JSON.stringify(buildAlphaSaveUserSettingsBody(form))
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

/* raw alpha response types for the phase-1 core methods (alpha 1.9 spec) */

/** POST /community/follow — alpha CommunityResponse. */
export interface AlphaCommunityActionResponse {
	community_view: AlphaCommunityViewRaw;
	discussion_languages?: number[];
}

/** GET /community/list — alpha ListCommunitiesResponse. */
export interface AlphaListCommunitiesResponse {
	communities: AlphaCommunityViewRaw[];
	next_page?: string | null;
}

/** Alpha InstanceWithoutFederationState — no federation_state field. */
export interface AlphaInstance {
	id: number;
	domain: string;
	published: string;
	updated?: string;
	software?: string;
	version?: string;
}

/** GET /federated_instances — alpha GetFederatedInstancesResponse. */
export interface AlphaFederatedInstancesResponse {
	federated_instances: {
		linked: AlphaInstance[];
		allowed: AlphaInstance[];
		blocked: AlphaInstance[];
	};
}

/** Alpha SiteMetadataView — subset of Lemmy's LinkMetadata (no content_type). */
export interface AlphaSiteMetadataView {
	title?: string;
	description?: string;
	image?: string;
	embed_video_url?: string;
}

/** GET /post/site_metadata. */
export interface AlphaSiteMetadataResponse {
	metadata: AlphaSiteMetadataView;
}

/** POST /upload/image — only `url` is meaningful (other spec fields are artifacts). */
export interface AlphaImageUploadResponse {
	url: string;
}

/** POST /user/block. */
export interface AlphaBlockPersonResponse {
	blocked: boolean;
	person_view: AlphaPersonViewRaw;
}

/** POST /community/block. */
export interface AlphaBlockCommunityResponse {
	community_view: AlphaCommunityViewRaw;
	blocked: boolean;
}

/** POST /site/block — alpha returns only `blocked` (Lemmy 0.19.6 matches). */
export interface AlphaBlockInstanceResponse {
	blocked: boolean;
}

/** POST /post/delete — only post_view is required by the alpha spec. */
export interface AlphaPostDeleteResponse {
	post_view: AlphaPostView;
	community_view?: AlphaCommunityViewRaw;
	moderators?: unknown[];
	cross_posts?: AlphaPostView[];
}
