import { describe, expect, it } from 'vitest';
import type { ContentView } from './content-views';
import type { AppNotification } from './notifications';
import { inboxContentEntry, mergeInboxFeed } from './inbox-feed';

const content = (id: number, published: string, type = 'reply') => ({ id, published, type }) as unknown as ContentView;
const milestone = (id: string, ts: number, read: boolean): AppNotification => ({
	id,
	ts,
	read,
	title: `Milestone ${id}`,
	body: '',
	kind: 'milestone'
});

const jan2 = new Date('2026-01-02T00:00:00Z').getTime();
const jan4 = new Date('2026-01-04T00:00:00Z').getTime();

describe('inbox feed merging', () => {
	const contentItems = [content(1, '2026-01-01T00:00:00Z'), content(2, '2026-01-03T00:00:00Z')];
	const milestones = [milestone('m1', jan2, false), milestone('m2', jan4, true)];

	it('merges local milestones and API content newest first', () => {
		expect(mergeInboxFeed(contentItems, milestones, 'New').map((entry) => entry.key)).toEqual([
			'milestone:m2',
			'content:reply:2',
			'milestone:m1',
			'content:reply:1'
		]);
	});

	it('reverses the merged feed for Old', () => {
		expect(mergeInboxFeed(contentItems, milestones, 'Old').map((entry) => entry.key)).toEqual([
			'content:reply:1',
			'milestone:m1',
			'content:reply:2',
			'milestone:m2'
		]);
	});

	it('filters only local milestones for Unread', () => {
		expect(mergeInboxFeed(contentItems, milestones, 'New', true).map((entry) => entry.key)).toEqual([
			'content:reply:2',
			'milestone:m1',
			'content:reply:1'
		]);
	});

	it('keeps content keys distinct across inbox types', () => {
		const reply = content(7, '2026-01-01T00:00:00Z', 'reply');
		const message = content(7, '2026-01-01T00:00:00Z', 'message');
		expect(inboxContentEntry(reply).key).not.toBe(inboxContentEntry(message).key);
	});
});
