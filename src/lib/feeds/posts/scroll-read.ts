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
}

// one observer per scroll container (root), shared by all posts in that feed
const observers = new Map<Element | null, IntersectionObserver>();
// in-flight mark-read requests, keyed by post id + direction, to avoid
// spamming the API with duplicate calls (but still allow toggling back)
const pendingRead = new Set<string>();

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

// mark a post as read/unread, both from scroll-read and from the UI toggle
export async function setPostRead(postId: number, read: boolean) {
	const key = `${postId}:${read}`;
	if (pendingRead.has(key)) {
		return;
	}
	const { client, loggedIn } = get(profile);
	if (!loggedIn) {
		return;
	}
	pendingRead.add(key);
	try {
		await client.markPostAsRead({ post_ids: [postId], read });
		// update only the lightweight read-state overlay, rebuilding the whole
		// feed store here would re-render every visible post on each mark
		postReadState.update((m) => {
			const next = new Map(m);
			next.set(postId, read);
			return next;
		});
	} catch (e) {
		console.error('failed to mark post as read', e);
	} finally {
		pendingRead.delete(key);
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
		if (isPostRead(postId, p.postView.read) || pendingRead.has(`${postId}:true`)) {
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
