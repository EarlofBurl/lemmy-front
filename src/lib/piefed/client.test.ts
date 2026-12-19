import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { detectSoftware, mapPerson, mapPost, mapPostView, PiefedClient } from './client';
import { createPiefedLemmyHttp } from './lemmy-adapter';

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

const alphaReplyView = {
	...alphaCommentView,
	comment_reply: {
		id: 200,
		comment_id: 200,
		recipient_id: 42,
		read: false,
		published: '2026-01-03T00:00:00Z'
	},
	recipient: alphaPerson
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

describe('PiefedClient write paths', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('likePost posts {post_id, score} to /post/like with bearer auth', async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ post_view: alphaPostView, community_view: {}, moderators: [], cross_posts: [] }), {
				status: 200
			})
		);
		vi.stubGlobal('fetch', fetchMock);
		const client = new PiefedClient('https://piefed.example');
		client.setJwt('tok');
		await client.likePost({ post_id: 100, score: 1 });
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/post/like');
		expect(init.method).toBe('POST');
		expect(JSON.parse(init.body)).toEqual({ post_id: 100, score: 1 });
		expect(init.headers.Authorization).toBe('Bearer tok');
	});

	it('createComment maps lemmy content -> alpha body', async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(
				JSON.stringify({
					comment_view: { comment: {}, creator: alphaPerson, post: alphaPost, community: alphaCommunity, counts: {} }
				}),
				{
					status: 200
				}
			)
		);
		vi.stubGlobal('fetch', fetchMock);
		const client = new PiefedClient('https://piefed.example');
		await client.createComment({ content: 'hi there', post_id: 100, parent_id: 5 });
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/comment');
		expect(JSON.parse(init.body)).toEqual({ body: 'hi there', post_id: 100, parent_id: 5, language_id: undefined });
	});

	it('markPostAsRead sends the batch form', async () => {
		const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);
		const client = new PiefedClient('https://piefed.example');
		const res = await client.markPostAsRead({ post_ids: [1, 2, 3], read: true });
		expect(res.success).toBe(true);
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/post/mark_as_read');
		expect(JSON.parse(init.body)).toEqual({ post_ids: [1, 2, 3], read: true });
	});

	it('savePost uses PUT /post/save', async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ post_view: alphaPostView, community_view: {}, moderators: [], cross_posts: [] }), {
				status: 200
			})
		);
		vi.stubGlobal('fetch', fetchMock);
		const client = new PiefedClient('https://piefed.example');
		await client.savePost({ post_id: 100, save: true });
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/post/save');
		expect(init.method).toBe('PUT');
		expect(JSON.parse(init.body)).toEqual({ post_id: 100, save: true });
	});
});

describe('PiefedClient saved/search/createPost', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('getPosts passes saved_only through', async () => {
		const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ posts: [] }), { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);
		const client = new PiefedClient('https://piefed.example');
		await client.getPosts({ limit: 10, saved_only: true, type_: 'Subscribed' });
		const [url] = fetchMock.mock.calls[0];
		expect(url).toContain('saved_only=true');
	});

	it('createPost maps lemmy name -> alpha title', async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ post_view: alphaPostView, community_view: {}, moderators: [], cross_posts: [] }), {
				status: 200
			})
		);
		vi.stubGlobal('fetch', fetchMock);
		const client = new PiefedClient('https://piefed.example');
		await client.createPost({ name: 'My post', community_id: 7, body: 'text', language_id: 2 });
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/post');
		expect(init.method).toBe('POST');
		expect(JSON.parse(init.body)).toMatchObject({ title: 'My post', community_id: 7, body: 'text', language_id: 2 });
	});

	it('search passes q and type_ as query params', async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ posts: [], comments: [], communities: [], users: [], type_: 'Posts' }), {
				status: 200
			})
		);
		vi.stubGlobal('fetch', fetchMock);
		const client = new PiefedClient('https://piefed.example');
		await client.search({ q: 'music', type_: 'Posts', limit: 5 });
		const [url] = fetchMock.mock.calls[0];
		expect(url).toContain('/api/alpha/search?');
		expect(url).toContain('q=music');
		expect(url).toContain('type_=Posts');
		expect(url).toContain('limit=5');
	});
});

describe('PiefedClient comment and inbox reads', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('fetches a single comment and forwards thread filters', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(new Response(JSON.stringify({ comment_view: alphaCommentView }), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ comments: [alphaCommentView] }), { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);
		const client = new PiefedClient('https://piefed.example');

		await client.getComment(200);
		await client.getComments({
			post_id: 100,
			parent_id: 200,
			sort: 'Hot',
			type_: 'All',
			max_depth: 8,
			depth_first: true
		});

		expect(fetchMock.mock.calls[0][0]).toBe('https://piefed.example/api/alpha/comment?id=200');
		const threadUrl = fetchMock.mock.calls[1][0];
		expect(threadUrl).toContain('/api/alpha/comment/list?');
		expect(threadUrl).toContain('post_id=100');
		expect(threadUrl).toContain('parent_id=200');
		expect(threadUrl).toContain('sort=Hot');
		expect(threadUrl).toContain('type_=All');
		expect(threadUrl).toContain('max_depth=8');
		expect(threadUrl).toContain('depth_first=true');
	});

	it('uses the alpha read endpoints, including mentions as comment replies', async () => {
		const fetchMock = vi
			.fn()
			.mockImplementation(() => Promise.resolve(new Response(JSON.stringify({}), { status: 200 })));
		vi.stubGlobal('fetch', fetchMock);
		const client = new PiefedClient('https://piefed.example');

		await client.markPersonMentionAsRead({ person_mention_id: 200, read: true });
		await client.markPrivateMessageAsRead({ private_message_id: 300, read: false });
		await client.markAllAsRead();

		expect(fetchMock.mock.calls[0][0]).toBe('https://piefed.example/api/alpha/comment/mark_as_read');
		expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ comment_reply_id: 200, read: true });
		expect(fetchMock.mock.calls[1][0]).toBe('https://piefed.example/api/alpha/private_message/mark_as_read');
		expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ private_message_id: 300, read: false });
		expect(fetchMock.mock.calls[2][0]).toBe('https://piefed.example/api/alpha/user/mark_all_as_read');
		expect(fetchMock.mock.calls[2][1].method).toBe('POST');
	});
});

describe('Piefed adapter comment and inbox reads', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('maps single comments and read responses to Lemmy shapes', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(new Response(JSON.stringify({ comment_view: alphaCommentView }), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ comment_reply_view: alphaReplyView }), { status: 200 }))
			.mockResolvedValueOnce(new Response(JSON.stringify({ comment_reply_view: alphaReplyView }), { status: 200 }))
			.mockResolvedValueOnce(
				new Response(JSON.stringify({ private_message_view: alphaPrivateMessageView }), { status: 200 })
			)
			.mockResolvedValueOnce(new Response(JSON.stringify({ replies: [] }), { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);
		const client = createPiefedLemmyHttp('https://piefed.example');

		const comment = await client.getComment({ id: 200 });
		expect(comment.comment_view.comment.content).toBe('A comment');

		const reply = await client.markCommentReplyAsRead({ comment_reply_id: 200, read: true });
		expect(reply.comment_reply_view.comment_reply.id).toBe(200);

		const mention = await client.markPersonMentionAsRead({ person_mention_id: 200, read: true });
		expect(mention.person_mention_view.person_mention.id).toBe(200);

		const pm = await client.markPrivateMessageAsRead({ private_message_id: 300, read: true });
		expect(pm.private_message_view.private_message.content).toBe('A private message');

		await expect(client.markAllAsRead()).resolves.toEqual({ replies: [] });
	});
});
