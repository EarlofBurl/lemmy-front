<style lang="scss">
	.post-overlay,
	.close-bg {
		position: fixed;
		inset: 0;
		top: var(--app-header-height);
	}
	.post-overlay {
		z-index: 1000;
	}
	.post-container {
		height: 100%;
		width: 100%;
		position: absolute;
		left: 0;
		right: 0;
		margin: 0 auto;
		overflow: auto;
		background: var(--sx-gray-875);
	}
	.close-bg {
		background: var(--sx-gray-transparent-darker);
		cursor: zoom-out;
	}
	@media (min-width: 800px) {
		.post-container {
			width: min(75vw, 60rem);
			border-left: 2px solid var(--sx-gray-400);
			border-right: 2px solid var(--sx-gray-400);
		}
	}
</style>

<Portal>
	<div class="post-overlay">
		<div class="close-bg" on:click={() => close('backdrop')} aria-hidden />
		<div class="post-container f-column" transition:fly|global={{ x: 20, duration: 100 }}>
			<PostPage
				{postView}
				{profileId}
				{initialScrollToComments}
				{commentsScrollRequest}
				diagnosticSession={overlayDiagnosticSession}
				closeable
				on:close={() => close('post')}
			/>
		</div>
	</div>
</Portal>

<script lang="ts">
	import { fly } from 'svelte/transition';
	import { createEventDispatcher, onMount, onDestroy, setContext } from 'svelte';
	import { Portal } from 'sheodox-ui';
	import PostPage from './PostPage.svelte';
	import type { PostView } from 'lemmy-js-client';
	import {
		diagnosticRouteKind,
		endFreezeDiagnosticSession,
		recordDiagnostic,
		startFreezeDiagnosticSession,
		type DiagnosticDetails
	} from './freeze-diagnostics';
	import { createOverlayMouseBackHandler, isMouseBackButton } from './feeds/posts/post-overlay';
	import { acquireBodyScrollLock } from './scroll-lock';
	import { acquirePreloadDataLock } from './preload-lock';
	const dispatch = createEventDispatcher<{ close: void }>();

	export let postView: PostView;
	export let profileId: string;
	export let initialScrollToComments = false;
	export let commentsScrollRequest = 0;
	let closeRequested = false;
	let releaseScrollLock: (() => void) | undefined;
	let releasePreloadDataLock: (() => void) | undefined;

	// Start during initialization, before child onMount callbacks load the post.
	const overlayDiagnosticSession = startFreezeDiagnosticSession('overlay-open', { postId: postView.post.id });

	function recordOverlayDiagnostic(type: string, details?: DiagnosticDetails): void {
		if (overlayDiagnosticSession) {
			recordDiagnostic(type, details, overlayDiagnosticSession);
		}
	}

	// PostVideo uses this to exempt the overlay's own video from the
	// "pause feed videos while the overlay is open" behavior
	setContext('inPostOverlay', true);

	function close(source: 'backdrop' | 'post' | 'mouse-back') {
		if (closeRequested) {
			return;
		}
		closeRequested = true;
		removeMouseBackListeners();
		recordOverlayDiagnostic('overlay-close-request', { source });
		dispatch('close');
	}

	function preventMouseBackDefault(event: MouseEvent): void {
		if (isMouseBackButton(event)) {
			event.preventDefault();
		}
	}

	const onMouseBack = createOverlayMouseBackHandler((event) => {
		recordOverlayDiagnostic('overlay-mouse-back', { button: event.button });
		close('mouse-back');
	});

	function removeMouseBackListeners(): void {
		if (typeof window === 'undefined') {
			return;
		}
		window.removeEventListener('mousedown', preventMouseBackDefault, true);
		window.removeEventListener('mouseup', onMouseBack, true);
		window.removeEventListener('auxclick', onMouseBack, true);
	}

	function onPopState(): void {
		recordOverlayDiagnostic('overlay-popstate', {
			route: diagnosticRouteKind(new URL(window.location.href)),
			bodyOverflow: document.body.style.overflow || ''
		});
	}

	onMount(() => {
		// SvelteKit tap preload starts on mousedown, before click/beforeNavigate.
		// Keep route data loading off for the overlay's entire mounted lifetime.
		const preloadBefore = document.body.getAttribute('data-sveltekit-preload-data');
		releasePreloadDataLock = acquirePreloadDataLock();
		recordOverlayDiagnostic('preload-data-lock', {
			before: preloadBefore,
			after: document.body.getAttribute('data-sveltekit-preload-data')
		});
		const overflowBefore = document.body.style.overflow || '';
		releaseScrollLock = acquireBodyScrollLock();
		recordOverlayDiagnostic('body-scroll-lock', {
			before: overflowBefore,
			after: document.body.style.overflow || ''
		});
		// Capture before application handlers and prevent the browser's default
		// history navigation. close() removes these listeners immediately; the
		// handler also guards against auxclick during the outro transition.
		window.addEventListener('mousedown', preventMouseBackDefault, true);
		window.addEventListener('mouseup', onMouseBack, true);
		window.addEventListener('auxclick', onMouseBack, true);
		window.addEventListener('popstate', onPopState);
	});
	onDestroy(() => {
		removeMouseBackListeners();
		if (typeof window !== 'undefined') {
			window.removeEventListener('popstate', onPopState);
		}
		if (releasePreloadDataLock) {
			// Only assigned in onMount, so document is guaranteed to exist here.
			const preloadBefore = document.body.getAttribute('data-sveltekit-preload-data');
			releasePreloadDataLock();
			releasePreloadDataLock = undefined;
			recordOverlayDiagnostic('preload-data-restore', {
				before: preloadBefore,
				after: document.body.getAttribute('data-sveltekit-preload-data')
			});
		}
		if (releaseScrollLock) {
			// Only assigned in onMount, so document is guaranteed to exist here.
			// The shared lock restores the exact previous overflow value once the
			// last overlapping overlay (for example a lightbox) has released.
			const overflowBefore = document.body.style.overflow || '';
			releaseScrollLock();
			releaseScrollLock = undefined;
			recordOverlayDiagnostic('body-scroll-restore', {
				before: overflowBefore,
				after: document.body.style.overflow || ''
			});
		}
		if (overlayDiagnosticSession) {
			endFreezeDiagnosticSession('overlay-close', overlayDiagnosticSession);
		}
	});
</script>
