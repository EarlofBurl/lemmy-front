import { browser } from '$app/environment';
import { get } from 'svelte/store';
import type { PostView } from 'lemmy-js-client';
import { profile } from '$lib/profiles/profiles';
import { getVirtualFeedScrollableElement } from '$lib/virtual-feed';
import type { ContentViewStore } from '$lib/content-views';

/*
 * Scroll-read: marks a post as read once it has been scrolled far enough
 * into the viewport (>= 50% visible, or its top edge scrolled past the top
 * of the feed), like Reddit. Read posts stay visible, they are only dimmed.
 */

interface MarkReadOnScrollParams {
	postView: PostView;
	store: ContentViewStore;
}

// one observer per scroll container (root), shared by all posts in that feed
const observers = new Map<Element | null, IntersectionObserver>();
// all content view stores that should be updated when a post is marked read
const stores = new Set<ContentViewStore>();
// posts we already sent a mark-read request for, to avoid spamming the API
const pendingRead = new Set<number>();

function getObserver(root: Element | null): IntersectionObserver {
	let observer = observers.get(root);
	if (!observer) {
		observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (!entry.isIntersecting) {
						continue;
					}
					const scrolledFarEnough = entry.intersectionRatio >= 0.5 || entry.boundingClientRect.top <= 0;
					if (!scrolledFarEnough) {
						continue;
					}
					const el = entry.target as HTMLElement;
					const postId = Number(el.dataset.postId);
					observer!.unobserve(el);
					void markPostRead(postId);
				}
			},
			// fire when a post enters the viewport and when half of it is visible
			{ root, threshold: [0, 0.5] }
		);
		observers.set(root, observer);
	}
	return observer;
}

async function markPostRead(postId: number) {
	if (pendingRead.has(postId)) {
		return;
	}
	const { client, loggedIn } = get(profile);
	if (!loggedIn) {
		return;
	}
	pendingRead.add(postId);
	try {
		await client.markPostAsRead({ post_ids: [postId], read: true });
		// update all visible feeds so the post gets dimmed immediately
		for (const store of stores) {
			store.updateViews((views) =>
				views.map((v) => (v.type === 'post' && v.id === postId ? { ...v, view: { ...v.view, read: true } } : v))
			);
		}
	} catch (e) {
		console.error('failed to mark post as read', e);
		pendingRead.delete(postId);
	}
}

export function markReadOnScroll(el: HTMLElement, params: MarkReadOnScrollParams) {
	if (!browser || typeof IntersectionObserver === 'undefined') {
		return;
	}

	const root = getVirtualFeedScrollableElement(el);
	const observer = getObserver(root);
	stores.add(params.store);

	const observe = (p: MarkReadOnScrollParams) => {
		el.dataset.postId = String(p.postView.post.id);
		if (p.postView.read || pendingRead.has(p.postView.post.id)) {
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
			stores.delete(params.store);
		}
	};
}
