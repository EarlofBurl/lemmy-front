// score milestone notifications for your own posts and comments:
// when one of them crosses an upvote milestone, send a notification that
// opens the post — or the comment in its post context — on click
import type { CommentView, LemmyHttp, PostView } from 'lemmy-js-client';
import { queueNotificationUrl, sendNotification, addNotification, notificationAccountScope } from './notifications';
import { nameAtInstance } from './nav-utils';

// 5, 10, 50, 100 and — for fun — 1000
export const SCORE_MILESTONES = [5, 10, 50, 100, 1000];

const STORAGE_KEY = 'score-milestone-notified';

type NotifiedMap = Record<string, number>;

// Milestones are account-specific. A global map both mixes accounts and
// makes a new login look like a fresh batch of old upvotes.
export function milestoneStorageKey(instance: string, username: string): string {
	return `${STORAGE_KEY}:${notificationAccountScope(instance, username)}`;
}

function milestoneNotificationKey(instance: string, username: string, itemKey: string, milestone: number): string {
	return `milestone:${milestoneStorageKey(instance, username)}:${itemKey}:${milestone}`;
}

interface MilestoneItem {
	key: string;
	upvotes: number;
}

// pure: which items crossed a milestone they haven't been notified about yet
export function crossedMilestones(items: MilestoneItem[], notified: NotifiedMap): { key: string; milestone: number }[] {
	const out: { key: string; milestone: number }[] = [];

	for (const item of items) {
		const last = notified[item.key] ?? 0;
		const crossed = SCORE_MILESTONES.filter((m) => m > last && m <= item.upvotes);
		if (crossed.length) {
			// one notification per item per check: the highest milestone reached
			out.push({ key: item.key, milestone: crossed[crossed.length - 1] });
		}
	}
	return out;
}

function loadNotified(instance: string, username: string): NotifiedMap | null {
	try {
		const raw = localStorage.getItem(milestoneStorageKey(instance, username));
		return raw ? (JSON.parse(raw) as NotifiedMap) : null;
	} catch {
		return null;
	}
}

function saveNotified(instance: string, username: string, map: NotifiedMap) {
	localStorage.setItem(milestoneStorageKey(instance, username), JSON.stringify(map));
}

function snippet(text: string, max = 80): string {
	const clean = text.replace(/\s+/g, ' ').trim();
	return clean.length > max ? `“${clean.slice(0, max)}…”` : clean ? `“${clean}”` : '';
}

export async function checkScoreMilestones(client: LemmyHttp, instance: string, username: string): Promise<void> {
	const res = await client.getPersonDetails({ username, sort: 'New', limit: 50, page: 1 });

	const items: MilestoneItem[] = [
		...res.posts.map((p: PostView) => ({ key: `post:${p.post.id}`, upvotes: p.counts.upvotes })),
		...res.comments.map((c: CommentView) => ({ key: `comment:${c.comment.id}`, upvotes: c.counts.upvotes }))
	];

	let notified = loadNotified(instance, username);

	// first run after enabling: seed the baseline without notifying,
	// so old highly-voted content doesn't fire a storm of notifications
	if (!notified) {
		notified = {};
		for (const item of items) {
			const reached = SCORE_MILESTONES.filter((m) => m <= item.upvotes);
			if (reached.length) {
				notified[item.key] = reached[reached.length - 1];
			}
		}
		saveNotified(instance, username, notified);
		return;
	}

	const crossed = crossedMilestones(items, notified);

	// Persist before sending anything. If the browser notification fails or
	// the user reloads/logs in immediately, the milestone is still recorded.
	for (const c of crossed) {
		notified[c.key] = c.milestone;
	}
	// Keep the notified map even when an item leaves the recent 50-item
	// window. Pruning it made old/read milestones fire again when the item
	// reappeared or the user logged in again. The map only contains items
	// that actually reached a milestone, so this is intentionally durable.
	saveNotified(instance, username, notified);

	for (const c of crossed) {
		const isPost = c.key.startsWith('post:');
		const id = Number(c.key.split(':')[1]);
		const view = isPost ? res.posts.find((p) => p.post.id === id) : res.comments.find((cv) => cv.comment.id === id);
		if (!view) {
			continue;
		}

		// Post pages use the same canonical /post/<id> route as the rest of
		// the app. The /c/<community>/post/<id> path only hosts edit/delete.
		const url = isPost ? `/${instance}/post/${id}` : `/${instance}/comment/${id}`;
		const what = isPost ? `post “${(view as PostView).post.name}”` : 'comment';
		const text = isPost ? (view as PostView).post.body ?? '' : (view as CommentView).comment.content;

		const added = addNotification({
			title: `${c.milestone} upvotes!`,
			body: `Your ${what} reached ${c.milestone} upvotes. ${snippet(text)}`,
			url,
			community: nameAtInstance(view.community),
			image: isPost ? (view as PostView).post.thumbnail_url ?? undefined : undefined,
			kind: 'milestone',
			scope: notificationAccountScope(instance, username),
			key: milestoneNotificationKey(instance, username, c.key, c.milestone)
		});
		if (added) {
			queueNotificationUrl(url);
			await sendNotification(
				`${c.milestone} upvotes!`,
				`Your ${what} reached ${c.milestone} upvotes. ${snippet(text)}`
			);
		}
	}
}
