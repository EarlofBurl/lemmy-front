import { writable } from 'svelte/store';

// whether the post overlay (post detail view over the feed) is open; feed
// videos pause while it is so they don't keep playing behind the overlay
export const postOverlayOpen = writable(false);

/** Clear global overlay state when the owning feed is destroyed or its profile changes. */
export function resetPostOverlay() {
	postOverlayOpen.set(false);
}

/** Firefox reports the physical mouse Back button as button 3. */
export function isMouseBackButton(event: Pick<MouseEvent, 'button'>): boolean {
	return event.button === 3;
}

type MouseBackEvent = Pick<MouseEvent, 'button' | 'preventDefault'>;

/** Close an open overlay before the destination route starts loading. */
export function closeOverlayBeforeNavigation(
	overlayPostId: number | null,
	record: () => void,
	close: () => void
): boolean {
	if (overlayPostId === null) {
		return false;
	}
	record();
	close();
	return true;
}

/**
 * Treat physical Back like the overlay's close controls, at most once even if
 * both mouseup and auxclick fire before Svelte finishes the outro transition.
 */
export function createOverlayMouseBackHandler(onBack: (event: MouseBackEvent) => void) {
	let handled = false;
	return (event: MouseBackEvent): boolean => {
		if (!isMouseBackButton(event)) {
			return false;
		}
		event.preventDefault();
		if (handled) {
			return false;
		}
		handled = true;
		onBack(event);
		return true;
	};
}
