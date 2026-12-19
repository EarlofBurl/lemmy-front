import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { detectSoftware, mapPerson, mapPost, mapPostView, PiefedClient } from './client';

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

describe('piefed mappers', () => {
	it('maps person user_name -> name and title -> display_name', () => {
		const p = mapPerson(alphaPerson);
		expect(p.name).toBe('alice');
		expect(p.display_name).toBe('Alice A.');
		expect(p.bot_account).toBe(false);
	});

	it('maps post title -> name and user_id -> creator_id', () => {
		const p = mapPost(alphaPost);
		expect(p.name).toBe('Hello PieFed');
		expect(p.creator_id).toBe(42);
		expect(p.community_id).toBe(7);
		expect(p.featured_community).toBe(false);
	});

	it('maps a full post view into lemmy shape', () => {
		const v = mapPostView(alphaPostView);
		expect(v.post.name).toBe('Hello PieFed');
		expect(v.creator.name).toBe('alice');
		expect(v.community.name).toBe('technology');
		expect(v.counts.score).toBe(12);
		expect(v.counts.upvotes).toBe(14);
		expect(v.creator_blocked).toBe(false);
		expect(v.unread_comments).toBe(1);
	});
});

describe('detectSoftware', () => {
	beforeEach(() => {
		vi.unstubAllGlobals();
	});
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('detects piefed when /api/alpha/site answers', async () => {
		const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);
		await expect(detectSoftware('https://piefed.example')).resolves.toBe('piefed');
		expect(fetchMock).toHaveBeenCalledWith(
			'https://piefed.example/api/alpha/site',
			expect.objectContaining({ signal: expect.anything() })
		);
	});

	it('defaults to lemmy when alpha 404s', async () => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 404 })));
		await expect(detectSoftware('https://lemmy.example')).resolves.toBe('lemmy');
	});

	it('defaults to lemmy on network errors', async () => {
		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
		await expect(detectSoftware('https://broken.example')).resolves.toBe('lemmy');
	});
});

describe('PiefedClient', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('logs in and sends the jwt as bearer token', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(new Response(JSON.stringify({ jwt: 'token123' }), { status: 200 }))
			.mockResolvedValueOnce(
				new Response(JSON.stringify({ posts: [alphaPostView], next_page: 'cursor' }), { status: 200 })
			);
		vi.stubGlobal('fetch', fetchMock);

		const client = new PiefedClient('https://piefed.example/');
		const login = await client.login('alice', 'hunter2');
		expect(login.jwt).toBe('token123');

		const feed = await client.getPosts({ limit: 10, sort: 'Hot', type_: 'All' });
		expect(feed.posts).toHaveLength(1);
		expect(feed.posts[0].post.name).toBe('Hello PieFed');
		expect(feed.next_page).toBe('cursor');

		const [loginUrl, loginInit] = fetchMock.mock.calls[0];
		expect(loginUrl).toBe('https://piefed.example/api/alpha/user/login');
		expect(JSON.parse(loginInit.body)).toEqual({ username: 'alice', password: 'hunter2' });

		const [feedUrl, feedInit] = fetchMock.mock.calls[1];
		expect(feedUrl).toContain('https://piefed.example/api/alpha/post/list?');
		expect(feedUrl).toContain('limit=10');
		expect(feedInit.headers.Authorization).toBe('Bearer token123');
	});

	it('throws on http errors', async () => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 404 })));
		const client = new PiefedClient('https://piefed.example');
		await expect(client.getSite()).rejects.toThrow('HTTP 404');
	});
});
