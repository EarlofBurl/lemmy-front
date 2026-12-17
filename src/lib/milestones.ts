// score milestone notifications for your own posts and comments:
// when one of them crosses an upvote milestone, send a notification that
// opens the post — or the comment in its post context — on click
import type { CommentView, LemmyHttp, PostView } from 'lemmy-js-client';
import { queueNotificationUrl, sendNotification, addNotification } from './notifications';
import { nameAtInstance } from './nav-utils';

// 5, 10, 50, 100 and — for fun — 1000
export const SCORE_MILESTONES = [5, 10, 50, 100, 1000];

const STORAGE_KEY = 'score-milestone-notified';

type NotifiedMap = Record<string, number>;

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

function loadNotified(): NotifiedMap | null {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		return raw ? (JSON.parse(raw) as NotifiedMap) : null;
	} catch {
		return null;
	}
}

function saveNotified(map: NotifiedMap) {
	localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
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

	let notified = loadNotified();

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
		saveNotified(notified);
		return;
	}

	const crossed = crossedMilestones(items, notified);

	for (const c of crossed) {
		notified[c.key] = c.milestone;

		const isPost = c.key.startsWith('post:');
		const id = Number(c.key.split(':')[1]);
		const view = isPost ? res.posts.find((p) => p.post.id === id) : res.comments.find((cv) => cv.comment.id === id);
		if (!view) {
			continue;
		}

		// post pages live under /c/<community>/post/<id> — a bare /post/<id>
		// would hit the catch-all route and not open the post
		const url = isPost
			? `/${instance}/c/${nameAtInstance((view as PostView).community)}/post/${id}`
			: `/${instance}/comment/${id}`;
		const what = isPost ? `post “${(view as PostView).post.name}”` : 'comment';
		const text = isPost ? (view as PostView).post.body ?? '' : (view as CommentView).comment.content;

		queueNotificationUrl(url);
		addNotification({
			title: `${c.milestone} upvotes!`,
			body: `Your ${what} reached ${c.milestone} upvotes. ${snippet(text)}`,
			url,
			community: nameAtInstance(view.community),
			image: isPost ? (view as PostView).post.thumbnail_url ?? undefined : undefined,
			kind: 'milestone',
			key: c.key
		});
		await sendNotification(`${c.milestone} upvotes!`, `Your ${what} reached ${c.milestone} upvotes. ${snippet(text)}`);
	}

	// prune entries for content that scrolled out of the recent window
	const keep = new Set(items.map((i) => i.key));
	for (const key of Object.keys(notified)) {
		if (!keep.has(key)) {
			delete notified[key];
		}
	}
	saveNotified(notified);
}
