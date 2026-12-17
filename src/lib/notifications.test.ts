import { describe, expect, it, beforeEach } from 'vitest';
import { get } from 'svelte/store';
import {
	addNotification,
	markAllNotificationsRead,
	markInboxNotificationsRead,
	markNotificationRead,
	notificationList,
	unreadNotificationCount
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
		const n = addNotification({ title: 'a', body: 'b' });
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

	it('caps the list at 100 entries', () => {
		for (let i = 0; i < 105; i++) {
			addNotification({ title: `n${i}`, body: '' });
		}
		expect(get(notificationList).length).toBe(100);
		expect(get(notificationList)[0].title).toBe('n104');
	});
});
