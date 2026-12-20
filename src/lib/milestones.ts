// score milestone notifications for your own posts and comments:
// when one of them crosses an upvote milestone, send a notification that
// opens the post — or the comment in its post context — on click
import type { CommentView, LemmyHttp, PostView } from 'lemmy-js-client';
import { get } from 'svelte/store';
import {
	queueNotificationUrl,
	sendNotification,
	addNotification,
	notificationAccountScope,
	notificationList
} from './notifications';
import { nameAtInstance } from './nav-utils';

// 5, 10, 50, 100 and — for fun — 1000
export const SCORE_MILESTONES = [5, 10, 50, 100, 1000];

const STORAGE_KEY = 'score-milestone-notified';
const OPT_IN_PREVIOUS_KEY = 'score-milestone-opt-in-previous';
const OPT_IN_GENERATION_KEY = 'score-milestone-opt-in-generation';

type NotifiedMap = Record<string, number>;

/** Record opt-in transitions so re-enabling seeds a fresh, silent baseline. */
export function syncUpvoteMilestoneOptIn(enabled: boolean): void {
	if (typeof localStorage === 'undefined') {
		return;
	}
	try {
		const wasEnabled = localStorage.getItem(OPT_IN_PREVIOUS_KEY) === 'true';
		if (enabled && !wasEnabled) {
			const generation = Number.parseInt(localStorage.getItem(OPT_IN_GENERATION_KEY) ?? '0', 10) || 0;
			localStorage.setItem(OPT_IN_GENERATION_KEY, String(generation + 1));
		}
		localStorage.setItem(OPT_IN_PREVIOUS_KEY, String(enabled));
	} catch {
		// Storage can be blocked; the regular milestone storage handles that too.
	}
}

function milestoneGenerationStorageKey(instance: string, username: string): string {
	return `${milestoneStorageKey(instance, username)}:opt-in-generation`;
}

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

// Add thumbnails to persisted milestones without creating entries or changing
// their identity/read state. Account-scoped keys prevent equal numeric IDs on
// other instances from being enriched accidentally.
function backfillMilestoneImages(
	views: ReadonlyMap<string, PostView | CommentView>,
	instance: string,
	username: string
): void {
	const keyPrefix = `milestone:${milestoneStorageKey(instance, username)}:`;
	const current = get(notificationList);
	let changed = false;
	const next = current.map((n) => {
		if (!n.key?.startsWith(keyPrefix) || n.image) {
			return n;
		}
		const itemKey = n.key.slice(keyPrefix.length).replace(/:\d+$/, '');
		const image = views.get(itemKey)?.post.thumbnail_url;
		if (!image) {
			return n;
		}
		changed = true;
		return { ...n, image };
	});
	if (changed) {
		notificationList.set(next);
	}
}

export async function checkScoreMilestones(
	client: LemmyHttp,
	instance: string,
	username: string,
	osNotificationsEnabled = true,
	optInActive: () => boolean = () => true
): Promise<void> {
	const res = await client.getPersonDetails({ username, sort: 'New', limit: 50, page: 1 });
	if (!optInActive()) {
		return;
	}
	const views = new Map<string, PostView | CommentView>();
	for (const p of res.posts) {
		views.set(`post:${p.post.id}`, p);
	}
	for (const c of res.comments) {
		views.set(`comment:${c.comment.id}`, c);
	}
	backfillMilestoneImages(views, instance, username);

	const items: MilestoneItem[] = [
		...res.posts.map((p: PostView) => ({ key: `post:${p.post.id}`, upvotes: p.counts.upvotes })),
		...res.comments.map((c: CommentView) => ({ key: `comment:${c.comment.id}`, upvotes: c.counts.upvotes }))
	];

	let notified = loadNotified(instance, username),
		generation = '0',
		baselineGeneration: string | null = null;
	try {
		generation = localStorage.getItem(OPT_IN_GENERATION_KEY) ?? '0';
		baselineGeneration = localStorage.getItem(milestoneGenerationStorageKey(instance, username));
	} catch {
		// Fall back to the original first-run behavior when storage is blocked.
	}

	// First run after enabling or re-enabling: silently raise the baseline to
	// current scores while retaining older entries, so there is no backlog storm.
	if (!notified || baselineGeneration !== generation) {
		notified = { ...(notified ?? {}) };
		for (const item of items) {
			const reached = SCORE_MILESTONES.filter((m) => m <= item.upvotes),
				latest = reached[reached.length - 1];
			if (latest !== undefined && latest > (notified[item.key] ?? 0)) {
				notified[item.key] = latest;
			}
		}
		saveNotified(instance, username, notified);
		try {
			localStorage.setItem(milestoneGenerationStorageKey(instance, username), generation);
		} catch {
			// The notified map is still the authoritative deduplication state.
		}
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
		const view = views.get(c.key);
		if (!view) {
			continue;
		}

		// Post pages use the same canonical /post/<id> route as the rest of
		// the app. The /c/<community>/post/<id> path only hosts edit/delete.
		const url = isPost ? `/${instance}/post/${id}` : `/${instance}/comment/${id}`;
		const what = isPost ? `post “${(view as PostView).post.name}”` : 'comment';
		const text = isPost ? (view as PostView).post.body ?? '' : (view as CommentView).comment.content;

		if (!optInActive()) {
			return;
		}
		const added = addNotification({
			title: `${c.milestone} upvotes!`,
			body: `Your ${what} reached ${c.milestone} upvotes. ${snippet(text)}`,
			url,
			community: nameAtInstance(view.community),
			image: view.post.thumbnail_url ?? undefined,
			kind: 'milestone',
			scope: notificationAccountScope(instance, username),
			key: milestoneNotificationKey(instance, username, c.key, c.milestone)
		});
		if (added && osNotificationsEnabled) {
			queueNotificationUrl(url);
			await sendNotification(
				`${c.milestone} upvotes!`,
				`Your ${what} reached ${c.milestone} upvotes. ${snippet(text)}`
			);
		}
	}
}
