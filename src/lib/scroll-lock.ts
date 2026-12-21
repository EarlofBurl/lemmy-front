/**
 * Shared, nestable body scroll lock.
 *
 * Several overlays (post overlay, lightbox, ...) can be open at the same
 * time, and each of them locks body scrolling while it is visible. Every
 * overlay acquires the lock on mount and releases it on destroy; only the
 * last release restores the exact inline overflow value that was present
 * before the first acquire. This way closing one overlay never unlocks the
 * body while another overlay still needs the lock, and no previous inline
 * value (for example a deliberate `auto`) is lost.
 */

let lockCount = 0;
let previousOverflow: string | undefined;

/**
 * Locks body scrolling and returns a release function for this acquire.
 * The release function is idempotent: releasing the same handle twice is a
 * no-op. Without a document (server-side rendering) both acquiring and
 * releasing are no-ops.
 */
export function acquireBodyScrollLock(): () => void {
	if (typeof document === 'undefined') {
		return () => undefined;
	}
	if (lockCount === 0) {
		previousOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
	}
	lockCount += 1;
	let released = false;
	return () => {
		if (released || lockCount === 0) {
			return;
		}
		released = true;
		lockCount -= 1;
		if (lockCount === 0) {
			document.body.style.overflow = previousOverflow ?? '';
			previousOverflow = undefined;
		}
	};
}
