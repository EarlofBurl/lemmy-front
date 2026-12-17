import { describe, expect, it, beforeEach } from 'vitest';
import { get } from 'svelte/store';
import {
	addNotification,
	markAllNotificationsRead,
	markInboxNotificationsRead,
	markNotificationRead,
	notificationList,
	removeNotification,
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

	it('dedupes entries by key', () => {
		addNotification({ title: 'a', body: 'b', key: 'inbox:comment:1' });
		const again = addNotification({ title: 'a2', body: 'b2', key: 'inbox:comment:1' });
		expect(again).toBeUndefined();
		expect(get(notificationList).length).toBe(1);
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
