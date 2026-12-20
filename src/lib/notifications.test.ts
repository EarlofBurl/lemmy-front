import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { get } from 'svelte/store';
import type { LemmyHttp } from 'lemmy-js-client';
import {
	addInboxNotifications,
	addNotification,
	clearPendingNotificationUrls,
	isMilestoneNotification,
	NOTIFICATION_OPEN_EVENT,
	notificationActionUrl,
	markAllNotificationsRead,
	markInboxNotificationsRead,
	markNotificationRead,
	milestoneNotificationMatchesAccount,
	notificationAccountScope,
	notificationMatchesBell,
	notificationList,
	normalizeNotificationUrl,
	removeNotification,
	sendNotification,
	unreadNotificationCount,
	updateInboxBaseline
} from './notifications';

describe('notification list', () => {
	beforeEach(() => {
		notificationList.set([]);
	});

	it('adds entries as unread, newest first, and counts them', () => {
		addNotification({ title: 'a', body: 'b', url: '/x/post/1' });
		addNotification({ title: 'c', body: 'd' });
		const list = get(notificationList);
		expect(list.map((n) => n.title)).toEqual(['c', 'a']);
		expect(get(unreadNotificationCount)).toBe(2);
		expect(list[0].read).toBe(false);
	});

	it('marks a single entry read', () => {
		const n = addNotification({ title: 'a', body: 'b' })!;
		markNotificationRead(n.id);
		expect(get(notificationList)[0].read).toBe(true);
		expect(get(unreadNotificationCount)).toBe(0);
	});

	it('marks all read', () => {
		addNotification({ title: 'a', body: 'b' });
		addNotification({ title: 'c', body: 'd' });
		markAllNotificationsRead();
		expect(get(unreadNotificationCount)).toBe(0);
	});

	it('inbox summaries auto-clear but others stay unread', () => {
		addNotification({ title: 'inbox', body: 'x', url: '/lemmy.world/inbox' });
		addNotification({ title: '100 upvotes!', body: 'y', url: '/lemmy.world/post/5' });
		markInboxNotificationsRead();
		const list = get(notificationList);
		expect(list.find((n) => n.title === 'inbox')?.read).toBe(true);
		expect(list.find((n) => n.title === '100 upvotes!')?.read).toBe(false);
		expect(get(unreadNotificationCount)).toBe(1);
	});

	it('dedupes entries by key and refreshes details without resetting identity or read state', () => {
		const first = addNotification({
			title: 'a',
			body: 'b',
			url: '/lemmy.world/c/community/post/1',
			key: 'inbox:comment:1'
		})!;
		markNotificationRead(first.id);
		const again = addNotification({
			title: 'a2',
			body: 'b2',
			url: '/lemmy.world/c/community/post/1',
			key: 'inbox:comment:1'
		});
		expect(again).toBeUndefined();
		const list = get(notificationList);
		expect(list.length).toBe(1);
		expect(list[0]).toMatchObject({
			id: first.id,
			ts: first.ts,
			read: true,
			title: 'a2',
			body: 'b2',
			url: '/lemmy.world/post/1'
		});
		// different key goes through
		expect(addNotification({ title: 'c', body: 'd', key: 'inbox:comment:2' })).toBeDefined();
		expect(get(notificationList).length).toBe(2);
	});

	it('dismiss removes the entry entirely', () => {
		const a = addNotification({ title: 'a', body: 'b' })!;
		const b = addNotification({ title: 'c', body: 'd' })!;
		removeNotification(a.id);
		const list = get(notificationList);
		expect(list.map((n) => n.id)).toEqual([b.id]);
		expect(get(unreadNotificationCount)).toBe(1);
	});

	it('caps the list at 100 entries', () => {
		for (let i = 0; i < 105; i++) {
			addNotification({ title: `n${i}`, body: '' });
		}
		expect(get(notificationList).length).toBe(100);
		expect(get(notificationList)[0].title).toBe('n104');
	});
});

describe('updateInboxBaseline', () => {
	it('seeds on first run, then only reports actual changes', () => {
		// fresh instance name => seeds
		expect(updateInboxBaseline('a.example', 3)).toBe('seeded');
		// unchanged count (e.g. after a page reload) => no re-trigger
		expect(updateInboxBaseline('a.example', 3)).toBe('same');
		// growth => notify once
		expect(updateInboxBaseline('a.example', 5)).toBe('grew');
		// same again (reload) => no re-trigger
		expect(updateInboxBaseline('a.example', 5)).toBe('same');
		// user read the inbox => dropped
		expect(updateInboxBaseline('a.example', 1)).toBe('dropped');
		expect(updateInboxBaseline('a.example', 1)).toBe('same');
	});

	it('seeds again when the instance changes', () => {
		expect(updateInboxBaseline('b.example', 2)).toBe('seeded');
		expect(updateInboxBaseline('b.example', 2)).toBe('same');
	});
});

describe('notification post links', () => {
	it('normalizes legacy community post URLs without touching edit/delete links', () => {
		expect(normalizeNotificationUrl('/piefed.social/c/technology@piefed.social/post/42')).toBe(
			'/piefed.social/post/42'
		);
		expect(normalizeNotificationUrl('/piefed.social/c/technology/post/42/')).toBe('/piefed.social/post/42');
		expect(normalizeNotificationUrl('/piefed.social/c/technology/post/42/edit')).toBe(
			'/piefed.social/c/technology/post/42/edit'
		);
		expect(normalizeNotificationUrl('/piefed.social/post/42')).toBe('/piefed.social/post/42');
	});

	it('normalizes URLs when adding new entries', () => {
		notificationList.set([]);
		const entry = addNotification({
			title: 'milestone',
			body: '',
			url: '/piefed.social/c/technology/post/42'
		});
		expect(entry?.url).toBe('/piefed.social/post/42');
	});
});

describe('notification click navigation', () => {
	class MockNotification {
		static permission = 'granted';
		static instances: MockNotification[] = [];
		onclick: (() => void) | null = null;

		constructor(
			public title: string,
			public options: { body: string }
		) {
			MockNotification.instances.push(this);
		}
	}

	class MockCustomEvent {
		type: string;
		detail: string;

		constructor(type: string, init: { detail: string }) {
			this.type = type;
			this.detail = init.detail;
		}
	}

	function mockStorage() {
		const values = new Map<string, string>();
		return {
			getItem: (key: string) => values.get(key) ?? null,
			setItem: (key: string, value: string) => values.set(key, String(value)),
			removeItem: (key: string) => values.delete(key)
		};
	}

	beforeEach(() => {
		MockNotification.instances = [];
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('maps only an explicit Tauri tap with a valid url', () => {
		expect(notificationActionUrl('tap', { url: '/lemmy.world/c/technology/post/42' })).toBe('/lemmy.world/post/42');
		expect(notificationActionUrl('dismiss', { url: '/lemmy.world/post/42' })).toBeUndefined();
		expect(notificationActionUrl('tap', {})).toBeUndefined();
		expect(notificationActionUrl('tap', { url: 42 })).toBeUndefined();
		expect(notificationActionUrl('tap', undefined)).toBeUndefined();
	});

	it('clears legacy queued urls without consuming them as clicks', () => {
		const storage = mockStorage();
		vi.stubGlobal('localStorage', storage);
		storage.setItem('pending-notification-urls', JSON.stringify(['/lemmy.world/post/42']));

		clearPendingNotificationUrls();

		expect(storage.getItem('pending-notification-urls')).toBeNull();
	});

	it('does nothing on display and emits a normalized url only on browser click', async () => {
		const storage = mockStorage();
		const dispatchEvent = vi.fn();
		const focus = vi.fn();
		vi.stubGlobal('localStorage', storage);
		vi.stubGlobal('window', { dispatchEvent, focus });
		vi.stubGlobal('CustomEvent', MockCustomEvent);
		vi.stubGlobal('Notification', MockNotification);

		await sendNotification('10 upvotes!', 'body', '/lemmy.world/c/technology/post/42');

		expect(MockNotification.instances).toHaveLength(1);
		expect(dispatchEvent).not.toHaveBeenCalled();
		expect(focus).not.toHaveBeenCalled();
		expect(storage.getItem('pending-notification-urls')).toBeNull();

		MockNotification.instances[0].onclick!();

		expect(focus).toHaveBeenCalledTimes(1);
		expect(dispatchEvent).toHaveBeenCalledTimes(1);
		const event = dispatchEvent.mock.calls[0][0] as MockCustomEvent;
		expect(event.type).toBe(NOTIFICATION_OPEN_EVENT);
		expect(event.detail).toBe('/lemmy.world/post/42');
	});

	it('only focuses the tab for a browser notification without a url', async () => {
		const dispatchEvent = vi.fn();
		const focus = vi.fn();
		vi.stubGlobal('window', { dispatchEvent, focus });
		vi.stubGlobal('CustomEvent', MockCustomEvent);
		vi.stubGlobal('Notification', MockNotification);

		await sendNotification('New reply', 'body');
		MockNotification.instances[0].onclick!();

		expect(focus).toHaveBeenCalledTimes(1);
		expect(dispatchEvent).not.toHaveBeenCalled();
	});
});

describe('account-scoped milestone notifications', () => {
	beforeEach(() => {
		notificationList.set([]);
	});

	it('matches only the current account and does not resurrect unread legacy entries', () => {
		const scoped = addNotification({
			title: '10 upvotes!',
			body: '',
			url: '/lemmy.world/post/1',
			kind: 'milestone',
			scope: notificationAccountScope('lemmy.world', 'alice')
		})!;
		expect(isMilestoneNotification(scoped)).toBe(true);
		expect(milestoneNotificationMatchesAccount(scoped, 'lemmy.world', 'alice')).toBe(true);
		expect(milestoneNotificationMatchesAccount(scoped, 'lemmy.world', 'alice', false)).toBe(true);
		expect(milestoneNotificationMatchesAccount({ ...scoped, read: true }, 'lemmy.world', 'alice', false)).toBe(false);
		expect(milestoneNotificationMatchesAccount(scoped, 'lemmy.world', 'bob')).toBe(false);
		expect(milestoneNotificationMatchesAccount(scoped, 'piefed.social', 'alice')).toBe(false);

		const legacyUnread = { ...scoped, id: 'legacy-unread', scope: undefined, read: false };
		expect(milestoneNotificationMatchesAccount(legacyUnread, 'lemmy.world', 'alice')).toBe(false);
		const legacyRead = { ...legacyUnread, read: true };
		expect(milestoneNotificationMatchesAccount(legacyRead, 'lemmy.world', 'bob')).toBe(true);
		expect(milestoneNotificationMatchesAccount(legacyRead, 'lemmy.world', 'bob', false)).toBe(false);
		expect(milestoneNotificationMatchesAccount(legacyRead, 'piefed.social', 'bob')).toBe(false);
		expect(isMilestoneNotification({ ...legacyRead, kind: undefined, title: '5 upvotes!' })).toBe(true);
	});

	it('hides milestone history from the bell while opted out without deleting it', () => {
		const milestone = addNotification({
			title: '10 upvotes!',
			body: '',
			kind: 'milestone',
			scope: notificationAccountScope('lemmy.world', 'alice')
		})!;
		const inbox = addNotification({ title: 'New reply', body: '', kind: 'inbox' })!;

		expect(notificationMatchesBell(milestone, 'lemmy.world', 'alice', false)).toBe(false);
		expect(notificationMatchesBell(milestone, 'lemmy.world', 'alice', true)).toBe(true);
		expect(notificationMatchesBell({ ...milestone, read: true }, 'lemmy.world', 'alice', true)).toBe(false);
		expect(notificationMatchesBell(inbox, 'lemmy.world', 'alice', false)).toBe(true);
		expect(get(notificationList)).toHaveLength(2);

		markAllNotificationsRead(notificationAccountScope('lemmy.world', 'alice'), false);
		const afterMarkAll = get(notificationList);
		expect(afterMarkAll.find((n) => n.id === milestone.id)?.read).toBe(false);
		expect(afterMarkAll.find((n) => n.id === inbox.id)?.read).toBe(true);
		expect(afterMarkAll).toHaveLength(2);
	});

	it('mark all read leaves another account’s scoped entries untouched', () => {
		const alice = addNotification({
			title: '10 upvotes!',
			body: '',
			kind: 'milestone',
			scope: notificationAccountScope('lemmy.world', 'alice')
		})!;
		const bob = addNotification({
			title: '10 upvotes!',
			body: '',
			kind: 'milestone',
			scope: notificationAccountScope('lemmy.world', 'bob')
		})!;

		markAllNotificationsRead(notificationAccountScope('lemmy.world', 'alice'));
		const list = get(notificationList);
		expect(list.find((n) => n.id === alice.id)?.read).toBe(true);
		expect(list.find((n) => n.id === bob.id)?.read).toBe(false);
	});
});

describe('inbox notification details', () => {
	const reply = {
		comment: {
			id: 42,
			published: '2026-12-19T12:00:00Z',
			content: '  A   reply\nwith details  '
		},
		creator: { name: 'Sxan', local: false, actor_id: 'https://piefed.zip/u/Sxan' },
		community: { name: 'science', local: true, actor_id: 'https://piefed.zip/c/science' },
		post: { thumbnail_url: 'https://piefed.zip/pictrs/image/thumb.png' },
		comment_reply: { id: 7 }
	};

	function mockClient(): LemmyHttp {
		return {
			getReplies: vi.fn().mockResolvedValue({ replies: [reply] }),
			getPersonMentions: vi.fn().mockResolvedValue({ mentions: [] }),
			getPrivateMessages: vi.fn().mockResolvedValue({ private_messages: [] })
		} as unknown as LemmyHttp;
	}

	beforeEach(() => {
		notificationList.set([]);
	});

	it('adds a normalized reply snippet with sender, community, image and deep link', async () => {
		await addInboxNotifications(mockClient(), 'piefed.zip');
		const list = get(notificationList);
		expect(list).toHaveLength(1);
		expect(list[0]).toMatchObject({
			title: 'New reply from Sxan@piefed.zip',
			body: 'A reply with details',
			community: 'science',
			image: 'https://piefed.zip/pictrs/image/thumb.png',
			url: '/piefed.zip/comment/42',
			key: 'inbox:reply:7',
			kind: 'inbox'
		});
	});

	it('enriches an existing entry without resetting its id, timestamp or read state', async () => {
		const existing = addNotification({
			title: 'Old title',
			body: '',
			url: '/piefed.zip/comment/42',
			key: 'inbox:reply:7',
			kind: 'inbox'
		})!;
		markNotificationRead(existing.id);

		await addInboxNotifications(mockClient(), 'piefed.zip');
		const list = get(notificationList);
		expect(list).toHaveLength(1);
		expect(list[0]).toMatchObject({
			id: existing.id,
			ts: existing.ts,
			read: true,
			title: 'New reply from Sxan@piefed.zip',
			body: 'A reply with details'
		});
	});
});
