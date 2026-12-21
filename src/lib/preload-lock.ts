const preloadDataAttribute = 'data-sveltekit-preload-data';

let lockCount = 0;
let hadPreviousAttribute = false;
let previousValue: string | null = null;

/**
 * Disable SvelteKit route-data preloading while a post overlay is open.
 *
 * SvelteKit starts tap preloads on mousedown, before click and beforeNavigate.
 * The router rereads this body attribute for every event, so setting it to
 * `off` closes that gap without changing application links. Nested locks are
 * supported and the last release restores the exact previous attribute,
 * including the distinction between an empty and a missing attribute.
 */
export function acquirePreloadDataLock(): () => void {
	if (typeof document === 'undefined') {
		return () => undefined;
	}

	if (lockCount === 0) {
		hadPreviousAttribute = document.body.hasAttribute(preloadDataAttribute);
		previousValue = document.body.getAttribute(preloadDataAttribute);
	}
	lockCount += 1;
	document.body.setAttribute(preloadDataAttribute, 'off');

	let released = false;
	return () => {
		if (released || lockCount === 0) {
			return;
		}
		released = true;
		lockCount -= 1;
		if (lockCount === 0) {
			if (hadPreviousAttribute) {
				document.body.setAttribute(preloadDataAttribute, previousValue ?? '');
			} else {
				document.body.removeAttribute(preloadDataAttribute);
			}
			hadPreviousAttribute = false;
			previousValue = null;
		}
	};
}
