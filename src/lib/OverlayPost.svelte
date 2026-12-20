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
		<div class="close-bg" on:click={close} aria-hidden />
		<div class="post-container f-column" transition:fly|global={{ x: 20, duration: 100 }}>
			<PostPage {postView} {initialScrollToComments} {commentsScrollRequest} closeable on:close />
		</div>
	</div>
</Portal>

<script lang="ts">
	import { fly } from 'svelte/transition';
	import { createEventDispatcher, onMount, onDestroy, setContext } from 'svelte';
	import { Portal } from 'sheodox-ui';
	import PostPage from './PostPage.svelte';
	import type { PostView } from 'lemmy-js-client';
	import { endFreezeDiagnosticSession, recordDiagnostic, startFreezeDiagnosticSession } from './freeze-diagnostics';
	const dispatch = createEventDispatcher<{ close: void }>();

	export let postView: PostView;
	export let initialScrollToComments = false;
	export let commentsScrollRequest = 0;

	// Start during initialization, before child onMount callbacks load the post.
	startFreezeDiagnosticSession('overlay-open', { postId: postView.post.id });

	// PostVideo uses this to exempt the overlay's own video from the
	// "pause feed videos while the overlay is open" behavior
	setContext('inPostOverlay', true);

	function close() {
		dispatch('close');
	}
	onMount(() => {
		recordDiagnostic('body-scroll-lock', {
			before: document.body.style.overflow || '',
			after: 'hidden'
		});
		document.body.style.overflow = 'hidden';
	});
	onDestroy(() => {
		recordDiagnostic('body-scroll-restore', {
			before: document.body.style.overflow || '',
			after: 'auto'
		});
		document.body.style.overflow = 'auto';
		endFreezeDiagnosticSession('overlay-close');
	});
</script>
