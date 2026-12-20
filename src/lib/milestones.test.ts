import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { get } from 'svelte/store';
import type { CommentView, LemmyHttp, PostView } from 'lemmy-js-client';
import {
	checkScoreMilestones,
	crossedMilestones,
	milestoneStorageKey,
	syncUpvoteMilestoneOptIn,
	SCORE_MILESTONES
} from './milestones';
import { markNotificationRead, notificationList, removeNotification } from './notifications';

describe('crossedMilestones', () => {
	it('detects the first crossed milestone', () => {
		expect(crossedMilestones([{ key: 'post:1', upvotes: 7 }], {})).toEqual([{ key: 'post:1', milestone: 5 }]);
	});

	it('detects the highest newly crossed milestone when several are passed at once', () => {
		expect(crossedMilestones([{ key: 'post:1', upvotes: 120 }], {})).toEqual([{ key: 'post:1', milestone: 100 }]);
	});

	it('does not re-notify an already notified milestone', () => {
		expect(crossedMilestones([{ key: 'post:1', upvotes: 12 }], { 'post:1': 10 })).toEqual([]);
	});

	it('notifies the next milestone after the last notified one', () => {
		expect(crossedMilestones([{ key: 'post:1', upvotes: 60 }], { 'post:1': 10 })).toEqual([
			{ key: 'post:1', milestone: 50 }
		]);
	});

	it('handles posts and comments independently', () => {
		const items = [
			{ key: 'post:1', upvotes: 1000 },
			{ key: 'comment:2', upvotes: 5 }
		];
		expect(crossedMilestones(items, {})).toEqual([
			{ key: 'post:1', milestone: 1000 },
			{ key: 'comment:2', milestone: 5 }
		]);
	});

	it('ignores items below all milestones', () => {
		expect(crossedMilestones([{ key: 'post:1', upvotes: 4 }], {})).toEqual([]);
	});

	it('has the expected milestone list', () => {
		expect(SCORE_MILESTONES).toEqual([5, 10, 50, 100, 1000]);
	});
});

function postWithUpvotes(upvotes: number): PostView {
	return {
		post: { id: 1, name: 'Old post', body: 'old body' },
		counts: { upvotes },
		community: { name: 'technology', local: true, actor_id: 'https://lemmy.world/c/technology' }
	} as PostView;
}

const commentThumbnail = 'https://lemmy.world/pictrs/image/comment-post-thumb.png';

function commentWithUpvotes(upvotes: number): CommentView {
	return {
		comment: { id: 2, content: 'A comment with enough text for a notification' },
		post: { id: 99, thumbnail_url: commentThumbnail },
		counts: { upvotes },
		community: { name: 'technology', local: true, actor_id: 'https://lemmy.world/c/technology' }
	} as CommentView;
}

function createStorage() {
	const values = new Map<string, string>();
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => values.set(key, String(value)),
		removeItem: (key: string) => values.delete(key),
		clear: () => values.clear(),
		key: (index: number) => [...values.keys()][index] ?? null,
		get length() {
			return values.size;
		}
	};
}

describe('score milestone persistence', () => {
	let storage: ReturnType<typeof createStorage>;
	let response: { posts: PostView[]; comments: CommentView[] };
	let client: LemmyHttp;

	beforeEach(() => {
		storage = createStorage();
		vi.stubGlobal('localStorage', storage);
		notificationList.set([]);
		response = { posts: [postWithUpvotes(100)], comments: [] };
		client = { getPersonDetails: vi.fn(async () => response) } as unknown as LemmyHttp;
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('seeds old milestones independently for each account and login', async () => {
		// Legacy global state must not be inherited by a newly scoped account.
		storage.setItem('score-milestone-notified', JSON.stringify({}));
		await checkScoreMilestones(client, 'lemmy.world', 'alice');
		expect(get(notificationList)).toHaveLength(0);
		expect(storage.getItem(milestoneStorageKey('lemmy.world', 'alice'))).toBe(JSON.stringify({ 'post:1': 100 }));

		// The same numeric post id on another account must not inherit alice's
		// map or produce a backlog of old notifications.
		await checkScoreMilestones(client, 'lemmy.world', 'bob');
		expect(get(notificationList)).toHaveLength(0);
		expect(storage.getItem(milestoneStorageKey('lemmy.world', 'bob'))).toBe(JSON.stringify({ 'post:1': 100 }));

		// Re-login with the same account is also silent for the old post.
		await checkScoreMilestones(client, 'lemmy.world', 'alice');
		expect(get(notificationList)).toHaveLength(0);
	});

	it('does not resurrect read or dismissed milestones when content leaves and re-enters the window', async () => {
		response.posts = [postWithUpvotes(5)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice');

		response.posts = [postWithUpvotes(10)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice');
		const entry = get(notificationList)[0];
		expect(entry.title).toBe('10 upvotes!');
		markNotificationRead(entry.id);
		removeNotification(entry.id);

		response.posts = [];
		await checkScoreMilestones(client, 'lemmy.world', 'alice');
		response.posts = [postWithUpvotes(10)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice');

		expect(get(notificationList)).toHaveLength(0);
		expect(storage.getItem(milestoneStorageKey('lemmy.world', 'alice'))).toBe(JSON.stringify({ 'post:1': 10 }));
	});

	it('allows later milestones for the same post without repeating earlier ones', async () => {
		response.posts = [postWithUpvotes(5)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice');
		response.posts = [postWithUpvotes(10)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice');
		response.posts = [postWithUpvotes(50)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice');

		expect(get(notificationList).map((n) => n.title)).toEqual(['50 upvotes!', '10 upvotes!']);
		expect(get(notificationList)[0].scope).toBe('lemmy.world:alice');
		await checkScoreMilestones(client, 'lemmy.world', 'alice');
		expect(get(notificationList)).toHaveLength(2);
	});

	it('keeps new milestones independent between accounts', async () => {
		response.posts = [postWithUpvotes(5)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice');
		await checkScoreMilestones(client, 'lemmy.world', 'bob');

		response.posts = [postWithUpvotes(10)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice');
		await checkScoreMilestones(client, 'lemmy.world', 'bob');

		const list = get(notificationList);
		expect(list).toHaveLength(2);
		expect(new Set(list.map((n) => n.scope))).toEqual(new Set(['lemmy.world:alice', 'lemmy.world:bob']));
	});

	it('adds the parent post thumbnail to comment milestones', async () => {
		response = { posts: [], comments: [commentWithUpvotes(5)] };
		await checkScoreMilestones(client, 'lemmy.world', 'alice');

		response.comments = [commentWithUpvotes(10)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice');

		expect(get(notificationList)).toHaveLength(1);
		expect(get(notificationList)[0]).toMatchObject({
			title: '10 upvotes!',
			url: '/lemmy.world/comment/2',
			image: commentThumbnail
		});
	});

	it('backfills missing thumbnails without recreating or marking existing milestones unread', async () => {
		response = { posts: [], comments: [commentWithUpvotes(10)] };
		storage.setItem(milestoneStorageKey('lemmy.world', 'alice'), JSON.stringify({ 'comment:2': 10 }));
		const key = `milestone:${milestoneStorageKey('lemmy.world', 'alice')}:comment:2:10`;
		notificationList.set([
			{
				id: 'existing-comment-milestone',
				ts: 123,
				title: '10 upvotes!',
				body: 'old body',
				url: '/lemmy.world/comment/2',
				read: true,
				kind: 'milestone',
				scope: 'lemmy.world:alice',
				key
			}
		]);

		await checkScoreMilestones(client, 'lemmy.world', 'alice');

		const list = get(notificationList);
		expect(list).toHaveLength(1);
		expect(list[0]).toMatchObject({
			id: 'existing-comment-milestone',
			ts: 123,
			body: 'old body',
			read: true,
			image: commentThumbnail
		});
	});

	it('does not queue navigation when displaying or disabling OS notifications', async () => {
		response.posts = [postWithUpvotes(5)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice');
		expect(storage.getItem('pending-notification-urls')).toBeNull();

		response.posts = [postWithUpvotes(10)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice', false);

		response.posts = [postWithUpvotes(50)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice');

		expect(get(notificationList).map((n) => n.title)).toEqual(['50 upvotes!', '10 upvotes!']);
		expect(storage.getItem('pending-notification-urls')).toBeNull();
	});

	it('seeds a silent fresh baseline on every opt-in transition', async () => {
		response.posts = [postWithUpvotes(5)];
		syncUpvoteMilestoneOptIn(false);
		syncUpvoteMilestoneOptIn(true);
		await checkScoreMilestones(client, 'lemmy.world', 'alice', false);
		expect(get(notificationList)).toHaveLength(0);

		response.posts = [postWithUpvotes(10)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice', false);
		expect(get(notificationList).map((n) => n.title)).toEqual(['10 upvotes!']);

		syncUpvoteMilestoneOptIn(false);
		syncUpvoteMilestoneOptIn(true);
		response.posts = [postWithUpvotes(50)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice', false);
		expect(get(notificationList).map((n) => n.title)).toEqual(['10 upvotes!']);
		expect(storage.getItem(milestoneStorageKey('lemmy.world', 'alice'))).toBe(JSON.stringify({ 'post:1': 50 }));

		response.posts = [postWithUpvotes(100)];
		await checkScoreMilestones(client, 'lemmy.world', 'alice', false);
		expect(get(notificationList).map((n) => n.title)).toEqual(['100 upvotes!', '10 upvotes!']);
	});

	it('aborts an in-flight check when the opt-in becomes inactive', async () => {
		let release!: () => void;
		client = {
			getPersonDetails: vi.fn(
				() =>
					new Promise((resolve) => {
						release = () => resolve(response);
					})
			)
		} as unknown as LemmyHttp;
		let active = true;
		const pending = checkScoreMilestones(client, 'lemmy.world', 'alice', false, () => active);

		active = false;
		release();
		await pending;

		expect(get(notificationList)).toHaveLength(0);
		expect(storage.getItem(milestoneStorageKey('lemmy.world', 'alice'))).toBeNull();
	});
});
