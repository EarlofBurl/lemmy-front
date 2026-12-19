/**
 * Phase-1 core tests: request paths/verbs/bodies, response mappers,
 * multipart upload, sort normalization, PiefedApiError, onExpire and the
 * runtime supported-method set. Contracts verified against the alpha 1.9
 * OpenAPI specs (/tmp/piefed-spec-*.json); no live calls.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
// Node 18 exposes File via node:buffer instead of as a global. The casts at
// the call sites only reconcile Node's and the DOM's type declarations.
import { File as NodeFile } from 'node:buffer';
import {
	ALPHA_COMMUNITY_LIST_SORTS,
	ALPHA_POST_LIST_SORTS,
	normalizeCommunityListSort,
	normalizePostListSort,
	PiefedApiError,
	PiefedClient
} from './client';
import { buildSupportedMethods, createPiefedLemmyHttp, PiefedUnsupportedError } from './lemmy-adapter';
import { PIEFED_SUPPORTED_METHODS } from './capabilities';

const alphaPerson = {
	id: 42,
	user_name: 'alice',
	title: 'Alice A.',
	avatar: 'https://piefed.social/pictrs/avatar.png',
	banned: false,
	bot: false,
	deleted: false,
	published: '2026-01-01T00:00:00Z',
	actor_id: 'https://piefed.social/u/alice',
	local: true,
	instance_id: 1
};

const alphaCommunity = {
	id: 7,
	name: 'technology',
	title: 'Technology',
	removed: false,
	deleted: false,
	nsfw: false,
	published: '2026-01-01T00:00:00Z',
	actor_id: 'https://piefed.social/c/technology',
	local: true,
	hidden: false,
	instance_id: 1,
	restricted_to_mods: false,
	banned: false
};

const alphaCommunityViewRaw = {
	community: alphaCommunity,
	subscribed: 'NotSubscribed',
	blocked: false,
	counts: {
		id: 7,
		subscriptions_count: 5,
		total_subscriptions_count: 6,
		post_count: 3,
		post_reply_count: 9,
		published: '2026-01-01T00:00:00Z',
		active_daily: 1,
		active_weekly: 2,
		active_monthly: 3,
		active_6monthly: 4
	}
};

const alphaPersonViewRaw = {
	person: alphaPerson,
	counts: { person_id: 42, post_count: 1, comment_count: 2 },
	is_admin: false
};

const alphaPost = {
	id: 100,
	title: 'Hello PieFed',
	url: 'https://example.com/article',
	body: 'post body',
	user_id: 42,
	community_id: 7,
	removed: false,
	locked: false,
	deleted: false,
	nsfw: false,
	published: '2026-01-02T00:00:00Z',
	thumbnail_url: 'https://piefed.social/pictrs/thumb.png',
	ap_id: 'https://piefed.social/post/100',
	local: true,
	language_id: 0
};

const alphaPostView = {
	post: alphaPost,
	creator: alphaPerson,
	community: alphaCommunity,
	counts: {
		post_id: 100,
		comments: 3,
		score: 12,
		upvotes: 14,
		downvotes: 2,
		published: '2026-01-02T00:00:00Z',
		newest_comment_time: '2026-01-03T00:00:00Z'
	},
	banned_from_community: false,
	creator_banned_from_community: false,
	creator_is_moderator: false,
	creator_is_admin: false,
	hidden: false,
	read: false,
	saved: false,
	subscribed: 'NotSubscribed',
	unread_comments: 1
};

const alphaCommentView = {
	comment: {
		id: 200,
		user_id: 42,
		post_id: 100,
		body: 'A comment',
		removed: false,
		deleted: false,
		published: '2026-01-03T00:00:00Z',
		ap_id: 'https://piefed.social/comment/200',
		local: true,
		path: '0.200',
		distinguished: false,
		language_id: 0
	},
	creator: alphaPerson,
	post: alphaPost,
	community: alphaCommunity,
	counts: {
		comment_id: 200,
		score: 1,
		upvotes: 1,
		downvotes: 0,
		published: '2026-01-03T00:00:00Z',
		child_count: 0
	},
	banned_from_community: false,
	creator_banned_from_community: false,
	creator_is_moderator: false,
	creator_is_admin: false,
	creator_blocked: false,
	saved: false,
	subscribed: 'NotSubscribed',
	my_vote: 0
};

const alphaPrivateMessageView = {
	private_message: {
		id: 300,
		creator_id: 42,
		recipient_id: 42,
		content: 'A private message',
		deleted: false,
		read: false,
		published: '2026-01-03T00:00:00Z',
		ap_id: 'https://piefed.social/private_message/300',
		local: true
	},
	creator: alphaPerson,
	recipient: alphaPerson
};

/** alpha /community/list sort enum, encoded independently from the spec */
const ALPHA_SORTS = [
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
];

/** every SortType lemmy-js-client 0.19.6 accepts */
const LEMMY_SORTS = [
	'Active',
	'Hot',
	'New',
	'Old',
	'TopDay',
	'TopWeek',
	'TopMonth',
	'TopYear',
	'TopAll',
	'MostComments',
	'NewComments',
	'TopHour',
	'TopSixHour',
	'TopTwelveHour',
	'TopThreeMonths',
	'TopSixMonths',
	'TopNineMonths',
	'Controversial',
	'Scaled'
];

function mockJson(body: unknown, status = 200, statusText = '') {
	const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, statusText }));
	vi.stubGlobal('fetch', fetchMock);
	return fetchMock;
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('phase-1 client request shapes', () => {
	it('followCommunity POSTs {community_id, follow} to /community/follow', async () => {
		const fetchMock = mockJson({ community_view: alphaCommunityViewRaw, discussion_languages: [1] });
		const client = new PiefedClient('https://piefed.example');
		const res = await client.followCommunity({ community_id: 7, follow: true });
		expect(res.community_view.community.id).toBe(7);
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/community/follow');
		expect(init.method).toBe('POST');
		expect(JSON.parse(init.body)).toEqual({ community_id: 7, follow: true });
	});

	it('listCommunities GETs /community/list with filters as query params', async () => {
		const fetchMock = mockJson({ communities: [alphaCommunityViewRaw], next_page: 'cursor' });
		const client = new PiefedClient('https://piefed.example');
		const res = await client.listCommunities({
			type_: 'All',
			sort: 'Hot',
			show_nsfw: true,
			page: 2,
			limit: 50
		});
		expect(res.communities).toHaveLength(1);
		expect(res.next_page).toBe('cursor');
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toContain('https://piefed.example/api/alpha/community/list?');
		expect(url).toContain('type_=All');
		expect(url).toContain('sort=Hot');
		expect(url).toContain('show_nsfw=true');
		expect(url).toContain('page=2');
		expect(url).toContain('limit=50');
		expect(init?.method).toBeUndefined(); // GET
		expect(init?.body).toBeUndefined();
	});

	it('getFederatedInstances GETs /federated_instances without params', async () => {
		const fetchMock = mockJson({
			federated_instances: {
				linked: [{ id: 1, domain: 'a.example', published: '2026-01-01T00:00:00Z', software: 'piefed' }],
				allowed: [],
				blocked: []
			}
		});
		const client = new PiefedClient('https://piefed.example');
		const res = await client.getFederatedInstances();
		expect(res.federated_instances.linked[0].domain).toBe('a.example');
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/federated_instances');
		expect(init?.body).toBeUndefined();
	});

	it('getSiteMetadata GETs /post/site_metadata with the url param', async () => {
		const fetchMock = mockJson({ metadata: { title: 'Example', description: 'Desc' } });
		const client = new PiefedClient('https://piefed.example');
		const res = await client.getSiteMetadata({ url: 'https://example.com/a b' });
		expect(res.metadata.title).toBe('Example');
		const [url] = fetchMock.mock.calls[0];
		expect(url).toContain('https://piefed.example/api/alpha/post/site_metadata?');
		expect(new URL(url).searchParams.get('url')).toBe('https://example.com/a b');
	});

	it('blockPerson POSTs {person_id, block} to /user/block', async () => {
		const fetchMock = mockJson({ blocked: true, person_view: alphaPersonViewRaw });
		const client = new PiefedClient('https://piefed.example');
		const res = await client.blockPerson({ person_id: 42, block: true });
		expect(res.blocked).toBe(true);
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/user/block');
		expect(init.method).toBe('POST');
		expect(JSON.parse(init.body)).toEqual({ person_id: 42, block: true });
	});

	it('blockCommunity POSTs {community_id, block} to /community/block', async () => {
		const fetchMock = mockJson({ community_view: alphaCommunityViewRaw, blocked: true });
		const client = new PiefedClient('https://piefed.example');
		await client.blockCommunity({ community_id: 7, block: true });
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/community/block');
		expect(init.method).toBe('POST');
		expect(JSON.parse(init.body)).toEqual({ community_id: 7, block: true });
	});

	it('blockInstance POSTs {instance_id, block} to /site/block', async () => {
		const fetchMock = mockJson({ blocked: true });
		const client = new PiefedClient('https://piefed.example');
		const res = await client.blockInstance({ instance_id: 3, block: true });
		expect(res).toEqual({ blocked: true });
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/site/block');
		expect(init.method).toBe('POST');
		expect(JSON.parse(init.body)).toEqual({ instance_id: 3, block: true });
	});

	it('deletePost POSTs {post_id, deleted} to /post/delete', async () => {
		const fetchMock = mockJson({ post_view: alphaPostView });
		const client = new PiefedClient('https://piefed.example');
		const res = await client.deletePost({ post_id: 100, deleted: true });
		expect(res.post_view.post.id).toBe(100);
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/post/delete');
		expect(init.method).toBe('POST');
		expect(JSON.parse(init.body)).toEqual({ post_id: 100, deleted: true });
	});

	it('deleteComment POSTs {comment_id, deleted} to /comment/delete', async () => {
		const fetchMock = mockJson({ comment_view: alphaCommentView });
		const client = new PiefedClient('https://piefed.example');
		const res = await client.deleteComment({ comment_id: 200, deleted: true });
		expect(res.comment_view.comment.id).toBe(200);
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/comment/delete');
		expect(init.method).toBe('POST');
		expect(JSON.parse(init.body)).toEqual({ comment_id: 200, deleted: true });
	});

	it('deletePrivateMessage POSTs to /private_message/delete', async () => {
		const fetchMock = mockJson({ private_message_view: alphaPrivateMessageView });
		const client = new PiefedClient('https://piefed.example');
		await client.deletePrivateMessage({ private_message_id: 300, deleted: true });
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/private_message/delete');
		expect(init.method).toBe('POST');
		expect(JSON.parse(init.body)).toEqual({ private_message_id: 300, deleted: true });
	});

	it('createPrivateMessage POSTs {content, recipient_id} to /private_message', async () => {
		const fetchMock = mockJson({ private_message_view: alphaPrivateMessageView });
		const client = new PiefedClient('https://piefed.example');
		await client.createPrivateMessage({ content: 'hi', recipient_id: 42 });
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/private_message');
		expect(init.method).toBe('POST');
		expect(JSON.parse(init.body)).toEqual({ content: 'hi', recipient_id: 42 });
	});

	it('editPrivateMessage PUTs {private_message_id, content} to /private_message', async () => {
		const fetchMock = mockJson({ private_message_view: alphaPrivateMessageView });
		const client = new PiefedClient('https://piefed.example');
		await client.editPrivateMessage({ private_message_id: 300, content: 'edited' });
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/private_message');
		expect(init.method).toBe('PUT');
		expect(JSON.parse(init.body)).toEqual({ private_message_id: 300, content: 'edited' });
	});
});

describe('uploadImage multipart', () => {
	it('POSTs /upload/image with FormData field "file" and no JSON content-type', async () => {
		const fetchMock = mockJson({ url: 'https://piefed.example/pictrs/image/abc.png' });
		const client = new PiefedClient('https://piefed.example');
		client.setJwt('tok');
		const file = new NodeFile(['fake-bytes'], 'pic.png', { type: 'image/png' }) as unknown as File;
		const res = await client.uploadImage({ image: file });
		expect(res.url).toBe('https://piefed.example/pictrs/image/abc.png');

		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/upload/image');
		expect(init.method).toBe('POST');
		expect(init.body).toBeInstanceOf(FormData);
		const data = init.body as FormData;
		const uploaded = data.get('file') as File;
		expect(uploaded).toBeTruthy();
		expect(uploaded.name).toBe('pic.png');
		// pictrs uses "images[]"; alpha expects exactly "file"
		expect(data.get('images[]')).toBeNull();
		// no Content-Type: the browser must generate the multipart boundary
		const headerNames = Object.keys((init.headers as Record<string, string>) ?? {});
		expect(headerNames.some((h) => h.toLowerCase() === 'content-type')).toBe(false);
		expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
	});

	it('gives plain Blobs a placeholder filename', async () => {
		const fetchMock = mockJson({ url: 'https://img.example/x.png' });
		const client = new PiefedClient('https://piefed.example');
		await client.uploadImage({ image: new Blob(['x'], { type: 'image/png' }) });
		const data = fetchMock.mock.calls[0][1].body as FormData;
		expect((data.get('file') as File).name).toBe('upload.jpg');
	});

	it('adapter returns the pictrs-compatible shape with url and no delete_url', async () => {
		mockJson({ url: 'https://piefed.example/pictrs/image/abc.png' });
		const client = createPiefedLemmyHttp('https://piefed.example');
		const res = await client.uploadImage({ image: new NodeFile(['x'], 'pic.png') as unknown as File });
		expect(res.msg).toBe('ok');
		expect(res.url).toBe('https://piefed.example/pictrs/image/abc.png');
		expect('delete_url' in res).toBe(false);
		expect(res.delete_url).toBeUndefined();
	});
});

describe('listCommunities sort normalization', () => {
	it('implementation enum matches the spec enum', () => {
		expect([...ALPHA_COMMUNITY_LIST_SORTS].sort()).toEqual([...ALPHA_SORTS].sort());
	});

	it('passes alpha-native values through unchanged', () => {
		for (const sort of ALPHA_SORTS) {
			expect(normalizeCommunityListSort(sort)).toBe(sort);
		}
	});

	it('collapses time-filtered Tops to TopAll and falls back to Hot', () => {
		expect(normalizeCommunityListSort('TopDay')).toBe('TopAll');
		expect(normalizeCommunityListSort('TopWeek')).toBe('TopAll');
		expect(normalizeCommunityListSort('TopHour')).toBe('TopAll');
		expect(normalizeCommunityListSort('TopNineMonths')).toBe('TopAll');
		expect(normalizeCommunityListSort('Scaled')).toBe('Hot');
		expect(normalizeCommunityListSort('MostComments')).toBe('Hot');
		expect(normalizeCommunityListSort('NewComments')).toBe('Hot');
		expect(normalizeCommunityListSort('Controversial')).toBe('Hot');
		expect(normalizeCommunityListSort(undefined)).toBeUndefined();
		expect(normalizeCommunityListSort('')).toBeUndefined();
	});

	it('normalizes every Lemmy SortType into the alpha enum', () => {
		for (const sort of LEMMY_SORTS) {
			const normalized = normalizeCommunityListSort(sort);
			expect(normalized, sort).toBeDefined();
			expect(ALPHA_SORTS, sort).toContain(normalized);
		}
	});

	it('client only ever emits alpha-enum sort values', async () => {
		for (const sort of LEMMY_SORTS) {
			const fetchMock = mockJson({ communities: [] });
			const client = new PiefedClient('https://piefed.example');
			await client.listCommunities({ sort, type_: 'All' });
			const [url] = fetchMock.mock.calls[0];
			const emitted = new URL(url).searchParams.get('sort');
			expect(ALPHA_SORTS, sort).toContain(emitted);
			vi.unstubAllGlobals();
		}
	});

	it('omits the sort param entirely when no sort is given', async () => {
		const fetchMock = mockJson({ communities: [] });
		const client = new PiefedClient('https://piefed.example');
		await client.listCommunities({ type_: 'Local' });
		const [url] = fetchMock.mock.calls[0];
		expect(new URL(url).searchParams.get('sort')).toBeNull();
	});
});

describe('post list sort normalization', () => {
	it('normalizes every Lemmy SortType into the alpha post/list enum', () => {
		for (const sort of LEMMY_SORTS) {
			const normalized = normalizePostListSort(sort);
			expect(normalized, sort).toBeDefined();
			expect(ALPHA_POST_LIST_SORTS, sort).toContain(normalized);
		}
		expect(normalizePostListSort('MostComments')).toBe('Hot');
		expect(normalizePostListSort('NewComments')).toBe('Hot');
		expect(normalizePostListSort('TopDay')).toBe('TopDay');
	});

	it('client never emits MostComments or NewComments to alpha post/list', async () => {
		for (const sort of ['MostComments', 'NewComments', 'Controversial']) {
			const fetchMock = mockJson({ posts: [] });
			const client = new PiefedClient('https://piefed.example');
			await client.getPosts({ sort });
			const [url] = fetchMock.mock.calls[0];
			expect(new URL(url).searchParams.get('sort')).toBe('Hot');
			vi.unstubAllGlobals();
		}
	});
});

describe('site session handling', () => {
	const siteResponse = {
		admins: [],
		site: { actor_id: 'https://piefed.example', name: 'PieFed' },
		version: '1.9.8'
	};
	const myUser = {
		local_user_view: {
			local_user: { id: 42, person_id: 42 },
			person: alphaPerson,
			counts: { post_count: 0, comment_count: 0 }
		}
	};

	it('prefers my_user from the alpha site response without a second request', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValue(new Response(JSON.stringify({ ...siteResponse, my_user: myUser }), { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);
		const client = createPiefedLemmyHttp('https://piefed.example', () => 'token');
		const site = await client.getSite();
		expect(site.my_user?.local_user_view.person.name).toBe('alice');
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('propagates a transient fallback /user/me failure instead of forcing logout', async () => {
		const onExpire = vi.fn();
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(new Response(JSON.stringify(siteResponse), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ message: 'temporary' }), { status: 500 }));
		vi.stubGlobal('fetch', fetchMock);
		const client = createPiefedLemmyHttp('https://piefed.example', () => 'token', onExpire);
		const err = await client.getSite().catch((e) => e);
		expect(err).toBeInstanceOf(PiefedApiError);
		expect(err.status).toBe(500);
		expect(onExpire).not.toHaveBeenCalled();
	});
});

describe('phase-1 adapter mappers', () => {
	it('followCommunity maps community_view and discussion_languages', async () => {
		mockJson({ community_view: alphaCommunityViewRaw, discussion_languages: [1, 2] });
		const client = createPiefedLemmyHttp('https://piefed.example');
		const res = await client.followCommunity({ community_id: 7, follow: true });
		expect(res.community_view.community.name).toBe('technology');
		expect(res.community_view.subscribed).toBe('NotSubscribed');
		// total_subscriptions_count is preferred over subscriptions_count
		expect(res.community_view.counts.subscribers).toBe(6);
		expect(res.community_view.counts.posts).toBe(3);
		expect(res.community_view.counts.comments).toBe(9);
		// alpha CommunityView has no banned_from_community
		expect(res.community_view.banned_from_community).toBe(false);
		expect(res.discussion_languages).toEqual([1, 2]);
	});

	it('listCommunities maps each community view', async () => {
		mockJson({ communities: [alphaCommunityViewRaw], next_page: 'cursor' });
		const client = createPiefedLemmyHttp('https://piefed.example');
		const res = await client.listCommunities({ type_: 'All', sort: 'TopDay', limit: 50, page: 2 });
		expect(res.communities).toHaveLength(1);
		expect(res.communities[0].community.name).toBe('technology');
		expect(res.communities[0].counts.users_active_day).toBe(1);
	});

	it('getFederatedInstances passes linked/allowed/blocked through', async () => {
		mockJson({
			federated_instances: {
				linked: [{ id: 1, domain: 'a.example', published: '2026-01-01T00:00:00Z', software: 'piefed', version: '1.9' }],
				allowed: [{ id: 2, domain: 'b.example', published: '2026-01-01T00:00:00Z' }],
				blocked: [{ id: 3, domain: 'c.example', published: '2026-01-01T00:00:00Z' }]
			}
		});
		const client = createPiefedLemmyHttp('https://piefed.example');
		const res = await client.getFederatedInstances();
		expect(res.federated_instances?.linked[0].domain).toBe('a.example');
		expect(res.federated_instances?.linked[0].software).toBe('piefed');
		expect(res.federated_instances?.allowed[0].id).toBe(2);
		expect(res.federated_instances?.blocked[0].id).toBe(3);
	});

	it('getSiteMetadata passes metadata through', async () => {
		mockJson({ metadata: { title: 'Example', description: 'Desc', image: 'https://img.example/x.png' } });
		const client = createPiefedLemmyHttp('https://piefed.example');
		const res = await client.getSiteMetadata({ url: 'https://example.com' });
		expect(res.metadata.title).toBe('Example');
		expect(res.metadata.image).toBe('https://img.example/x.png');
	});

	it('blockPerson maps person_view and blocked', async () => {
		mockJson({ blocked: true, person_view: alphaPersonViewRaw });
		const client = createPiefedLemmyHttp('https://piefed.example');
		const res = await client.blockPerson({ person_id: 42, block: true });
		expect(res.blocked).toBe(true);
		expect(res.person_view.person.name).toBe('alice');
		expect(res.person_view.counts.post_count).toBe(1);
		expect(res.person_view.is_admin).toBe(false);
	});

	it('blockCommunity maps community_view and blocked', async () => {
		mockJson({ community_view: alphaCommunityViewRaw, blocked: true });
		const client = createPiefedLemmyHttp('https://piefed.example');
		const res = await client.blockCommunity({ community_id: 7, block: true });
		expect(res.blocked).toBe(true);
		expect(res.community_view.community.name).toBe('technology');
	});

	it('blockInstance returns only {blocked}', async () => {
		mockJson({ blocked: true });
		const client = createPiefedLemmyHttp('https://piefed.example');
		const res = await client.blockInstance({ instance_id: 3, block: true });
		expect(res).toEqual({ blocked: true });
	});

	it('deletePost maps post_view', async () => {
		mockJson({ post_view: alphaPostView });
		const client = createPiefedLemmyHttp('https://piefed.example');
		const res = await client.deletePost({ post_id: 100, deleted: true });
		expect(res.post_view.post.name).toBe('Hello PieFed');
		expect(res.post_view.creator.name).toBe('alice');
	});

	it('deleteComment maps comment_view and defaults recipient_ids to []', async () => {
		// alpha omits recipient_ids entirely
		mockJson({ comment_view: alphaCommentView });
		const client = createPiefedLemmyHttp('https://piefed.example');
		const res = await client.deleteComment({ comment_id: 200, deleted: true });
		expect(res.comment_view.comment.content).toBe('A comment');
		expect(res.recipient_ids).toEqual([]);
	});

	it('createPrivateMessage maps private_message_view', async () => {
		mockJson({ private_message_view: alphaPrivateMessageView });
		const client = createPiefedLemmyHttp('https://piefed.example');
		const res = await client.createPrivateMessage({ content: 'hi', recipient_id: 42 });
		expect(res.private_message_view.private_message.content).toBe('A private message');
		expect(res.private_message_view.creator.name).toBe('alice');
		expect(res.private_message_view.recipient.name).toBe('alice');
	});

	it('editPrivateMessage maps private_message_view', async () => {
		mockJson({ private_message_view: alphaPrivateMessageView });
		const client = createPiefedLemmyHttp('https://piefed.example');
		const res = await client.editPrivateMessage({ private_message_id: 300, content: 'edited' });
		expect(res.private_message_view.private_message.id).toBe(300);
	});

	it('deletePrivateMessage maps private_message_view', async () => {
		mockJson({ private_message_view: alphaPrivateMessageView });
		const client = createPiefedLemmyHttp('https://piefed.example');
		const res = await client.deletePrivateMessage({ private_message_id: 300, deleted: true });
		expect(res.private_message_view.private_message.id).toBe(300);
	});
});

describe('PiefedApiError', () => {
	it('parses JSON error bodies with string codes', async () => {
		mockJson({ code: 'not_logged_in', message: 'Please log in' }, 401, 'Unauthorized');
		const client = new PiefedClient('https://piefed.example');
		const err = await client.getSite().catch((e) => e);
		expect(err).toBeInstanceOf(PiefedApiError);
		expect(err.status).toBe(401);
		expect(err.statusText).toBe('Unauthorized');
		expect(err.code).toBe('not_logged_in');
		expect(err.path).toBe('/site');
		expect(err.message).toContain('HTTP 401 Unauthorized');
		expect(err.message).toContain('not_logged_in');
		expect(err.message).toContain('Please log in');
	});

	it('reads the error name from the spec-style status field when code is numeric', async () => {
		// alpha spec Error schema: {code: integer, status: string (error name), message}
		mockJson({ code: 401, status: 'not_logged_in', message: 'Nope' }, 401, 'Unauthorized');
		const client = new PiefedClient('https://piefed.example');
		const err = await client.getSite().catch((e) => e);
		expect(err).toBeInstanceOf(PiefedApiError);
		expect(err.code).toBe('not_logged_in');
	});

	it('keeps plain-text bodies and the HTTP status in the message', async () => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 404 })));
		const client = new PiefedClient('https://piefed.example');
		const err = await client.getSite().catch((e) => e);
		expect(err).toBeInstanceOf(PiefedApiError);
		expect(err.status).toBe(404);
		expect(err.code).toBeUndefined();
		expect(err.message).toContain('HTTP 404');
		expect(err.message).toContain('nope');
	});

	it('survives malformed JSON bodies without a SyntaxError', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue(new Response('{not json', { status: 500, statusText: 'Server Error' }))
		);
		const client = new PiefedClient('https://piefed.example');
		const err = await client.getSite().catch((e) => e);
		expect(err).toBeInstanceOf(PiefedApiError);
		expect(err.message).toContain('HTTP 500 Server Error');
		expect(err.message).toContain('{not json');
	});

	it('handles empty error bodies', async () => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 502 })));
		const client = new PiefedClient('https://piefed.example');
		const err = await client.getSite().catch((e) => e);
		expect(err).toBeInstanceOf(PiefedApiError);
		expect(err.status).toBe(502);
		expect(err.message).toContain('HTTP 502');
	});

	it('structures network failures instead of leaking a bare fetch TypeError', async () => {
		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
		const client = new PiefedClient('https://piefed.example');
		const err = await client.getSite().catch((e) => e);
		expect(err).toBeInstanceOf(PiefedApiError);
		expect(err.status).toBe(0);
		expect(err.code).toBe('network_error');
		expect(err.path).toBe('/site');
		expect(err.message).toContain('network error');
		expect(err.message).toContain('offline');
	});
});

describe('onExpire', () => {
	it('invokes onExpire on HTTP 401 and still throws the PiefedApiError', async () => {
		const onExpire = vi.fn();
		mockJson({ message: 'session expired' }, 401, 'Unauthorized');
		const client = new PiefedClient('https://piefed.example');
		client.onExpire = onExpire;
		await expect(client.getSite()).rejects.toBeInstanceOf(PiefedApiError);
		expect(onExpire).toHaveBeenCalledTimes(1);
		expect(onExpire.mock.calls[0][0]).toBeInstanceOf(PiefedApiError);
		expect(onExpire.mock.calls[0][0].status).toBe(401);
	});

	it('invokes onExpire for not_logged_in codes on non-401 statuses', async () => {
		const onExpire = vi.fn();
		mockJson({ code: 'not_logged_in', message: 'Nope' }, 400);
		const client = new PiefedClient('https://piefed.example');
		client.onExpire = onExpire;
		await expect(client.getSite()).rejects.toBeInstanceOf(PiefedApiError);
		expect(onExpire).toHaveBeenCalledTimes(1);
		expect(onExpire.mock.calls[0][0].code).toBe('not_logged_in');
	});

	it('does not invoke onExpire for unrelated errors', async () => {
		const onExpire = vi.fn();
		mockJson({ message: 'boom' }, 500);
		const client = new PiefedClient('https://piefed.example');
		client.onExpire = onExpire;
		await expect(client.getSite()).rejects.toBeInstanceOf(PiefedApiError);
		expect(onExpire).not.toHaveBeenCalled();
	});

	it('adapter wires the third createPiefedLemmyHttp argument', async () => {
		const onExpire = vi.fn();
		mockJson({}, 401, 'Unauthorized');
		const client = createPiefedLemmyHttp('https://piefed.example', undefined, onExpire);
		await expect(client.getSite()).rejects.toBeInstanceOf(PiefedApiError);
		expect(onExpire).toHaveBeenCalledTimes(1);
	});
});

describe('supported method set', () => {
	it('runtime supported keys match PIEFED_SUPPORTED_METHODS exactly', () => {
		const supported = buildSupportedMethods(new PiefedClient('https://piefed.example'));
		expect(Object.keys(supported).sort()).toEqual([...PIEFED_SUPPORTED_METHODS].sort());
		for (const method of PIEFED_SUPPORTED_METHODS) {
			expect(typeof supported[method], method).toBe('function');
		}
	});

	it('proxy still rejects methods outside the supported set', async () => {
		const client = createPiefedLemmyHttp('https://piefed.example') as unknown as Record<string, () => Promise<unknown>>;
		await expect(client.vote()).rejects.toThrow(PiefedUnsupportedError);
		await expect(client.deleteImage()).rejects.toThrow(PiefedUnsupportedError);
	});

	it('does not expose a then property and become a thenable', async () => {
		const client = createPiefedLemmyHttp('https://piefed.example');
		expect((client as unknown as { then?: unknown }).then).toBeUndefined();
		await expect(Promise.resolve(client)).resolves.toBe(client);
	});

	it('keeps lazy JWT resolution at call time', async () => {
		let token: string | undefined = 'first';
		// fresh Response per call — a Response body can only be read once
		const fetchMock = vi
			.fn()
			.mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ blocked: true }), { status: 200 })));
		vi.stubGlobal('fetch', fetchMock);
		const client = createPiefedLemmyHttp('https://piefed.example', () => token);
		await client.blockInstance({ instance_id: 3, block: true });
		expect((fetchMock.mock.calls[0][1].headers as Record<string, string>).Authorization).toBe('Bearer first');
		token = 'second';
		await client.blockInstance({ instance_id: 3, block: true });
		expect((fetchMock.mock.calls[1][1].headers as Record<string, string>).Authorization).toBe('Bearer second');
	});
});
