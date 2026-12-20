import type { ContentView } from './content-views';
import type { AppNotification } from './notifications';
import { parseDate } from './utils';

export type InboxFeedEntry =
	| {
			kind: 'content';
			key: string;
			published: number;
			content: ContentView;
	  }
	| {
			kind: 'milestone';
			key: string;
			published: number;
			milestone: AppNotification;
	  };

export function inboxContentEntry(content: ContentView): InboxFeedEntry {
	return {
		kind: 'content',
		key: `content:${content.type}:${content.id}`,
		published: parseDate(content.published).getTime(),
		content
	};
}

export function mergeInboxFeed(
	content: ContentView[],
	milestones: AppNotification[],
	sort: string,
	unreadOnly = false
): InboxFeedEntry[] {
	const entries: InboxFeedEntry[] = [
		...content.map(inboxContentEntry),
		...milestones
			.filter((milestone) => !unreadOnly || !milestone.read)
			.map((milestone) => ({
				kind: 'milestone' as const,
				key: `milestone:${milestone.id}`,
				published: milestone.ts,
				milestone
			}))
	];
	const direction = sort === 'Old' ? 1 : -1;
	return entries.sort((a, b) => direction * (a.published - b.published) || a.key.localeCompare(b.key));
}
