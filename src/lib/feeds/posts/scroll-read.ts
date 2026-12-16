import { browser } from '$app/environment';
import { get, writable } from 'svelte/store';
import type { PostView } from 'lemmy-js-client';
import { profile } from '$lib/profiles/profiles';
import { getVirtualFeedScrollableElement } from '$lib/virtual-feed';
import type { ContentView, ContentViewPost, ContentViewStore } from '$lib/content-views';
import { loadFeedData } from '$lib/feed-query';

/*
 * Scroll-read: marks a post as read once it has fully left the scroll
 * viewport (i.e. it disappeared while scrolling), like Reddit. Read posts
 * stay fully visible, they just get a read icon in the vote row.
 */

interface MarkReadOnScrollParams {
	postView: PostView;
	store: ContentViewStore;
	// whether the user wants posts marked read by scrolling at all,
	// from the "Mark posts as read when you scroll past them" setting
	enabled: boolean;
}

// one observer per scroll container (root), shared by all posts in that feed
const observers = new Map<Element | null, IntersectionObserver>();

// batched mark-read requests: scrolling marks many posts in quick
// succession, one API call per post quickly hits an instance's rate
// limit. posts are queued and flushed together instead.
const readQueue = new Map<number, boolean>();
let flushTimeout: ReturnType<typeof setTimeout> | undefined;
const FLUSH_DELAY_MS = 2000;
const FLUSH_BATCH_SIZE = 50;

// lightweight read-state overlay (postId -> read), so toggling a post's read
// state doesn't rebuild the whole feed store (which would re-render every
// visible post). Components read this instead of postView.read.
export const postReadState = writable<Map<number, boolean>>(new Map());

export function isPostRead(postId: number, fallback: boolean): boolean {
	return get(postReadState).get(postId) ?? fallback;
}

function getObserver(root: Element | null): IntersectionObserver {
	let observer = observers.get(root);
	if (!observer) {
		observer = new IntersectionObserver(
			(entries) => {
				const rootRect = root ? (root as HTMLElement).getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
				for (const entry of entries) {
					const el = entry.target as HTMLElement;
					if (entry.isIntersecting) {
						// remember that this post is currently on screen
						el.dataset.readVisible = '1';
						continue;
					}
					const wasVisible = el.dataset.readVisible === '1';
					delete el.dataset.readVisible;
					// only mark as read once the post has fully left the scroll
					// viewport, and only if it was actually visible before, so
					// posts below the viewport or detached by the virtual feed
					// are never marked
					if (!wasVisible || !el.isConnected) {
						continue;
					}
					const rect = entry.boundingClientRect;
					if (rect.bottom <= rootRect.top || rect.top >= rootRect.bottom) {
						const postId = Number(el.dataset.postId);
						observer!.unobserve(el);
						void setPostRead(postId, true);
					}
				}
			},
			{ root, threshold: 0 }
		);
		observers.set(root, observer);
	}
	return observer;
}

// mark a post as read/unread, both from scroll-read and from the UI
// toggle. the local state updates immediately, the api call is queued
// and flushed in batches
export function setPostRead(postId: number, read: boolean) {
	const { loggedIn } = get(profile);
	if (!loggedIn) {
		return;
	}
	// update only the lightweight read-state overlay, rebuilding the whole
	// feed store here would re-render every visible post on each mark
	postReadState.update((m) => {
		const next = new Map(m);
		next.set(postId, read);
		return next;
	});
	// last write wins, so toggling a post back and forth is sent once
	readQueue.set(postId, read);
	if (readQueue.size >= FLUSH_BATCH_SIZE) {
		flushReadQueue();
		return;
	}
	if (!flushTimeout) {
		flushTimeout = setTimeout(flushReadQueue, FLUSH_DELAY_MS);
	}
}

async function flushReadQueue() {
	if (flushTimeout) {
		clearTimeout(flushTimeout);
		flushTimeout = undefined;
	}
	if (readQueue.size === 0) {
		return;
	}
	const { client, loggedIn } = get(profile);
	if (!loggedIn) {
		readQueue.clear();
		return;
	}
	// group by read direction so one flush can mark and unmark together
	const groups = new Map<boolean, number[]>();
	for (const [postId, read] of readQueue) {
		const ids = groups.get(read) ?? [];
		ids.push(postId);
		groups.set(read, ids);
	}
	readQueue.clear();
	for (const [read, postIds] of groups) {
		try {
			await client.markPostAsRead({ post_ids: postIds, read });
		} catch (e) {
			console.error('failed to mark posts as read', e);
		}
	}
}

export function markReadOnScroll(el: HTMLElement, params: MarkReadOnScrollParams) {
	if (!browser || typeof IntersectionObserver === 'undefined') {
		return;
	}

	const root = getVirtualFeedScrollableElement(el);
	const observer = getObserver(root);

	const observe = (p: MarkReadOnScrollParams) => {
		const postId = p.postView.post.id;
		el.dataset.postId = String(postId);
		if (!p.enabled || isPostRead(postId, p.postView.read)) {
			observer.unobserve(el);
			return;
		}
		observer.observe(el);
	};

	observe(params);

	return {
		update(newParams: MarkReadOnScrollParams) {
			params = newParams;
			observe(params);
		},
		destroy() {
			observer.unobserve(el);
		}
	};
}

/*
 * Cross-device read-state sync: Lemmy stores the read flag server-side
 * (post_actions), so posts marked read in another client (Boost, Voyager, ...)
 * carry read=true on the next fetch. A cached feed restored from the
 * timeline cache still has the flags from fetch time, so after restoring
 * we re-fetch the read state in the background — without touching the feed
 * contents or the scroll position — and merge it into the read-state overlay.
 */

export interface ReadSyncQuery {
	type?: string;
	listing?: string;
	sort?: string;
	communityName?: string;
	username?: string;
}

// pure: merge server read flags into the local overlay. pending local
// toggles (not yet sent to the server) always win over the server state
export function mergeReadState(
	current: Map<number, boolean>,
	updates: Map<number, boolean>,
	pending: Set<number>
): Map<number, boolean> {
	let changed = false;
	const next = new Map(current);
	for (const [id, read] of updates) {
		if (pending.has(id)) {
			continue;
		}
		const existing = next.get(id);
		if (existing === read || (existing === undefined && !read)) {
			continue;
		}
		next.set(id, read);
		changed = true;
	}
	return changed ? next : current;
}

// at most one sync per interval, so flipping between pages quickly
// doesn't hammer the instance
const READ_SYNC_MIN_INTERVAL_MS = 30_000;
// how many feed pages to re-fetch at most when looking for the cached posts
const READ_SYNC_MAX_PAGES = 3;

let lastReadSyncAt = 0;
let lastReadSyncRequest: { query: ReadSyncQuery; postIds: Set<number> } | undefined;

export function syncReadStatesForCachedFeed(query: ReadSyncQuery, items: ContentView[]): void {
	if (!browser) {
		return;
	}
	const { loggedIn } = get(profile);
	if (!loggedIn) {
		return;
	}
	const postIds = new Set<number>();
	for (const cv of items) {
		if (cv.type === 'post') {
			postIds.add((cv as ContentViewPost).view.post.id);
		}
	}
	if (postIds.size === 0) {
		return;
	}
	lastReadSyncRequest = { query, postIds };
	runReadSync();
}

// re-run the last sync, e.g. when the window regains focus (the user may have
// marked posts read on their phone in the meantime)
export function resyncReadStates(): void {
	if (lastReadSyncRequest) {
		runReadSync();
	}
}

function runReadSync(): void {
	const request = lastReadSyncRequest;
	if (!request || !browser) {
		return;
	}
	const { loggedIn } = get(profile);
	if (!loggedIn) {
		return;
	}
	if (Date.now() - lastReadSyncAt < READ_SYNC_MIN_INTERVAL_MS) {
		return;
	}
	lastReadSyncAt = Date.now();

	void (async () => {
		const remaining = new Set(request.postIds);
		try {
			for (let page = 1; page <= READ_SYNC_MAX_PAGES && remaining.size > 0; page++) {
				// includeRead so read flags are returned even when the feed
				// itself hides read posts
				const data = await loadFeedData({ ...request.query, page, includeRead: true });
				if (data.postViews.length === 0) {
					break;
				}
				const updates = new Map<number, boolean>();
				for (const pv of data.postViews) {
					if (remaining.delete(pv.post.id)) {
						updates.set(pv.post.id, pv.read);
					}
				}
				postReadState.update((m) => mergeReadState(m, updates, new Set(readQueue.keys())));
				if (data.postViews.length < 50) {
					break;
				}
			}
		} catch {
			// rate limited or offline — the next restore/focus retries
		}
	})();
}
