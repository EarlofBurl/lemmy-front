import { browser } from '$app/environment';
import { get, writable } from 'svelte/store';
import type { LemmyHttp, PostView } from 'lemmy-js-client';
import { profile, profiles, type Profile } from '$lib/profiles/profiles';
import { accountScope } from '$lib/account-scope';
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
	/** Committed feed profile; stale feeds must not write into the newly active account. */
	profileId?: string;
	// whether the user wants posts marked read by scrolling at all,
	// from the "Mark posts as read when you scroll past them" setting
	enabled: boolean;
}

// one observer per scroll container (root), shared by all posts in that feed.
// refcounted per root: every mounted markReadOnScroll action holds one
// reference for its whole lifetime, and when the last element of a root is
// destroyed the observer is disconnected and deleted, so detached roots (e.g.
// virtual feeds that were left) are not retained.
interface RootObserverEntry {
	observer: IntersectionObserver;
	refs: number;
}
const observers = new Map<Element | null, RootObserverEntry>();

// batched mark-read requests: scrolling marks many posts in quick
// succession, one API call per post quickly hits an instance's rate
// limit. posts are queued per account and flushed together instead.
interface AccountReadQueue {
	client: LemmyHttp;
	changes: Map<number, boolean>;
}
const readQueue = new Map<string, AccountReadQueue>();
let readQueueSize = 0;
let flushTimeout: ReturnType<typeof setTimeout> | undefined;
const FLUSH_DELAY_MS = 2000;
const FLUSH_BATCH_SIZE = 50;

// lightweight read-state overlay (account + postId -> read), so toggling a
// post's read state doesn't rebuild the whole feed store. Components read this
// instead of postView.read.
//
// Retention policy: entries are deliberately kept for the whole session, not
// pruned. The overlay is the only record of local read toggles for posts whose
// postView.read is stale (a feed restored from the timeline cache keeps the
// flags from fetch time), and an explicit "unread" entry must keep overriding
// a server-side read=true. Pruning entries — e.g. after a successful flush or
// when a feed is left — would make restored feeds fall back to stale flags
// until the next background sync and could drop toggles that are still
// queued. Entries are small (scope:postId -> boolean) and only exist for posts
// the user actually toggled or scrolled past, so retaining them is safe.
export const postReadState = writable<Map<string, boolean>>(new Map());

function readStateKey(scope: string, postId: number): string {
	return `${scope}:${postId}`;
}

export function isPostRead(
	postId: number,
	fallback: boolean,
	state: Map<string, boolean> = get(postReadState),
	activeProfile: Pick<Profile, 'instance' | 'username'> = get(profile)
): boolean {
	const scope = accountScope(activeProfile.instance, activeProfile.username);
	return state.get(readStateKey(scope, postId)) ?? fallback;
}

function acquireObserver(root: Element | null): IntersectionObserver {
	let record = observers.get(root);
	if (!record) {
		const observer = new IntersectionObserver(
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
						observer.unobserve(el);
						void setPostRead(postId, true, el.dataset.readProfileId || undefined);
					}
				}
			},
			{ root, threshold: 0 }
		);
		record = { observer, refs: 0 };
		observers.set(root, record);
	}
	record.refs++;
	return record.observer;
}

function releaseObserver(root: Element | null, observer: IntersectionObserver, el: HTMLElement): void {
	const record = observers.get(root);
	// the identity check makes a stale or repeated release a no-op: it must
	// not tear down an observer that was re-created for the same root after
	// this action's reference was already released
	if (!record || record.observer !== observer) {
		return;
	}
	record.observer.unobserve(el);
	if (--record.refs <= 0) {
		record.observer.disconnect();
		observers.delete(root);
	}
}

// mark a post as read/unread, both from scroll-read and from the UI
// toggle. the local state updates immediately, the api call is queued
// and flushed in batches
export function setPostRead(postId: number, read: boolean, expectedProfileId?: string) {
	const activeProfile = get(profile);
	if (!activeProfile.loggedIn || (expectedProfileId !== undefined && activeProfile.id !== expectedProfileId)) {
		return;
	}
	const scope = accountScope(activeProfile.instance, activeProfile.username);
	// update only the lightweight read-state overlay, rebuilding the whole
	// feed store here would re-render every visible post on each mark. the map
	// is mutated in place instead of copied on every mark: svelte stores treat
	// object values as always changed (safe_not_equal), so subscribers (e.g.
	// $postReadState in PostLayout) are still notified on every mark and
	// re-read the updated state from the same map reference.
	postReadState.update((m) => {
		m.set(readStateKey(scope, postId), read);
		return m;
	});

	// last write wins per account/post, so toggling a post back and forth is sent once
	const queued = readQueue.get(scope);
	if (queued) {
		if (!queued.changes.has(postId)) {
			readQueueSize++;
		}
		queued.client = activeProfile.client;
		queued.changes.set(postId, read);
	} else {
		readQueue.set(scope, { client: activeProfile.client, changes: new Map([[postId, read]]) });
		readQueueSize++;
	}
	if (readQueueSize >= FLUSH_BATCH_SIZE) {
		void flushReadQueue();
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
	const batches = Array.from(readQueue.entries());
	readQueue.clear();
	readQueueSize = 0;
	if (!get(profile).loggedIn) {
		return;
	}
	for (const [scope, batch] of batches) {
		// A switch may finish with the originating account's client. Removed
		// accounts and a guest context must not write in the background.
		const accountStillExists = get(profiles).some((p) => p.jwt && accountScope(p.instance, p.username) === scope);
		if (!accountStillExists) {
			continue;
		}
		// group by read direction so one flush can mark and unmark together
		const groups = new Map<boolean, number[]>();
		for (const [postId, read] of batch.changes) {
			const ids = groups.get(read) ?? [];
			ids.push(postId);
			groups.set(read, ids);
		}
		for (const [read, postIds] of groups) {
			try {
				await batch.client.markPostAsRead({ post_ids: postIds, read });
			} catch (e) {
				console.error('failed to mark posts as read', e);
			}
		}
	}
}

export function markReadOnScroll(el: HTMLElement, params: MarkReadOnScrollParams) {
	if (!browser || typeof IntersectionObserver === 'undefined') {
		return;
	}

	const root = getVirtualFeedScrollableElement(el);
	// one reference per mounted action, held until destroy — also while the
	// element is not observed (already read or disabled), so the observer for
	// a root lives exactly as long as that root has any mounted elements
	const observer = acquireObserver(root);
	let released = false;

	const observe = (p: MarkReadOnScrollParams) => {
		if (released) {
			return;
		}
		const postId = p.postView.post.id;
		el.dataset.postId = String(postId);
		el.dataset.readProfileId = p.profileId ?? '';
		if (p.profileId !== undefined && get(profile).id !== p.profileId) {
			observer.unobserve(el);
			return;
		}
		if (!p.enabled || isPostRead(postId, p.postView.read)) {
			observer.unobserve(el);
			return;
		}
		observer.observe(el);
	};

	observe(params);

	return {
		update(newParams: MarkReadOnScrollParams) {
			if (released) {
				return;
			}
			params = newParams;
			observe(params);
		},
		destroy() {
			if (released) {
				return;
			}
			released = true;
			delete el.dataset.readProfileId;
			releaseObserver(root, observer, el);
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
export function mergeReadState<Key>(
	current: Map<Key, boolean>,
	updates: Map<Key, boolean>,
	pending: Set<Key>
): Map<Key, boolean> {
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

interface ReadSyncRequest {
	scope: string;
	query: ReadSyncQuery;
	postIds: Set<number>;
}
let lastReadSyncRequest: ReadSyncRequest | undefined;
const lastReadSyncAtByAccount = new Map<string, number>();

export function syncReadStatesForCachedFeed(query: ReadSyncQuery, items: ContentView[]): void {
	if (!browser) {
		return;
	}
	const activeProfile = get(profile);
	if (!activeProfile.loggedIn) {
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
	lastReadSyncRequest = {
		scope: accountScope(activeProfile.instance, activeProfile.username),
		query,
		postIds
	};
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
	const activeProfile = get(profile);
	if (!activeProfile.loggedIn) {
		return;
	}
	const scope = accountScope(activeProfile.instance, activeProfile.username);
	if (request.scope !== scope) {
		return;
	}
	const now = Date.now(),
		lastReadSyncAt = lastReadSyncAtByAccount.get(scope) ?? 0;
	if (now - lastReadSyncAt < READ_SYNC_MIN_INTERVAL_MS) {
		return;
	}
	lastReadSyncAtByAccount.set(scope, now);
	const activeClient = activeProfile.client,
		isCurrent = () => {
			const current = get(profile);
			return (
				current.loggedIn &&
				current.client === activeClient &&
				accountScope(current.instance, current.username) === scope
			);
		};

	void (async () => {
		const remaining = new Set(request.postIds);
		try {
			for (let page = 1; page <= READ_SYNC_MAX_PAGES && remaining.size > 0; page++) {
				if (!isCurrent()) {
					return;
				}
				// includeRead so read flags are returned even when the feed
				// itself hides read posts
				const data = await loadFeedData({ ...request.query, page, includeRead: true });
				if (!isCurrent()) {
					return;
				}
				if (data.postViews.length === 0) {
					break;
				}
				const updates = new Map<string, boolean>();
				for (const pv of data.postViews) {
					if (remaining.delete(pv.post.id)) {
						updates.set(readStateKey(scope, pv.post.id), pv.read);
					}
				}
				const pending = new Set(
					[...(readQueue.get(scope)?.changes.keys() ?? [])].map((postId) => readStateKey(scope, postId))
				);
				postReadState.update((m) => mergeReadState(m, updates, pending));
				if (data.postViews.length < 50) {
					break;
				}
			}
		} catch {
			// rate limited or offline — the next restore/focus retries
		}
	})();
}
