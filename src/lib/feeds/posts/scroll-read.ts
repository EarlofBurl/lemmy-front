import { browser } from '$app/environment';
import { get, writable } from 'svelte/store';
import type { PostView } from 'lemmy-js-client';
import { profile } from '$lib/profiles/profiles';
import { getVirtualFeedScrollableElement } from '$lib/virtual-feed';
import type { ContentViewStore } from '$lib/content-views';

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
