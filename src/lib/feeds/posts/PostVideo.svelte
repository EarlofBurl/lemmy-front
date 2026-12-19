<style lang="scss">
	.post-video {
		position: relative;
		max-height: 70vh;
		display: flex;
		justify-content: center;
		background: #000;
		border-radius: 8px;
		overflow: hidden;
	}
	video {
		max-height: 70vh;
		max-width: 100%;
	}
	.video-controls {
		position: absolute;
		bottom: 0.5rem;
		right: 0.5rem;
		display: flex;
		gap: 0.5rem;
		align-items: center;
		background: rgba(0, 0, 0, 0.55);
		border-radius: 8px;
		padding: 0.25rem 0.5rem;
	}
	.video-controls button {
		background: none;
		border: none;
		color: #fff;
		cursor: pointer;
		margin: 0;
		padding: 0.15rem;
		display: inline-flex;
	}
	.video-controls input[type='range'] {
		width: 6rem;
		margin: 0;
	}
	iframe {
		width: 100%;
		aspect-ratio: 16 / 9;
		border: 0;
	}
	.video-facade {
		position: relative;
		width: 100%;
		aspect-ratio: 16 / 9;
		border: none;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(0, 0, 0, 0.6);
		color: #fff;
		padding: 0;
	}
	.video-facade img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: contain;
		opacity: 0.7;
	}
	.video-facade .play {
		position: relative;
		font-size: 3rem;
		background: rgba(0, 0, 0, 0.6);
		border-radius: 50%;
		width: 5rem;
		height: 5rem;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.video-facade .play-label {
		position: absolute;
		bottom: 0.75rem;
		font-weight: 600;
	}
	.video-fallback {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		aspect-ratio: 16 / 9;
		background: #000;
		text-decoration: none;
	}
	.video-fallback img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: contain;
		opacity: 0.4;
	}
	.video-fallback .play-label {
		position: relative;
		color: #fff;
		font-weight: 600;
		padding: 0.5rem 1rem;
		background: rgba(0, 0, 0, 0.6);
		border-radius: 8px;
	}
</style>

<div class="post-video" bind:this={rootEl}>
	{#if videoFileUrl && !videoFailed}
		<video
			bind:this={videoEl}
			src={videoFileUrl}
			controls
			muted
			loop
			playsinline
			preload="metadata"
			on:error={() => (videoFailed = true)}
		/>
		<div class="video-controls">
			<input type="range" min="0" max="1" step="0.05" value={volume} aria-label="Volume" on:input={onVolumeChange} />
			<button on:click={togglePip} title="Picture in Picture" aria-label="Picture in Picture">
				<Icon icon="window-restore" />
			</button>
		</div>
	{:else if embedVideoUrl}
		{#if videoActivated}
			<iframe
				bind:this={iframeEl}
				src={embedIframeSrc}
				title={postView.post.name}
				allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
				allowfullscreen
			/>
		{:else}
			<!-- click-to-play facade; visibility-driven: mounts the player
			     when scrolled into view, unmounts it when it leaves the
			     viewport, so only visible videos play and load -->
			<button class="video-facade" on:click|stopPropagation={activate}>
				{#if facadeImageUrl}
					<img src={facadeImageUrl} alt="" />
				{/if}
				<span class="play"><Icon icon="play" /></span>
				<span class="play-label">Play video</span>
			</button>
		{/if}
	{:else if videoFailed}
		<!-- the native video file is unplayable (dead link or hotlink
		     protected) and no iframe player is available -->
		<a class="video-fallback" href={postView.post.url} target="_blank" rel="noopener noreferrer">
			{#if facadeImageUrl}
				<img src={facadeImageUrl} alt="" />
			{/if}
			<span class="play-label">Open video on the source site</span>
		</a>
	{/if}
</div>

<script lang="ts" context="module">
	import { FULLY_VISIBLE } from './video-coordinator';
</script>

<script lang="ts">
	import { onDestroy, onMount, getContext } from 'svelte';
	import { browser } from '$app/environment';
	import type { PostView } from 'lemmy-js-client';
	import { Icon } from 'sheodox-ui';
	import { makePostAssertions } from './post-utils';
	import { postOverlayOpen } from './post-overlay';
	import { coordinateVideos, registerVideo, unregisterVideo, type VideoParticipant } from './video-coordinator';
	import { recordDiagnostic } from '$lib/freeze-diagnostics';

	export let postView: PostView;

	// the overlay's own video keeps playing while it is open; feed videos
	// stop so they don't keep playing behind the overlay
	const inPostOverlay = getContext('inPostOverlay') === true;

	let rootEl: HTMLElement;
	let videoEl: HTMLVideoElement;
	let iframeEl: HTMLIFrameElement;
	// every video starts playing when it is scrolled into view and stops
	// when it leaves the viewport: native videos are paused/resumed, iframe
	// players mount/unmount
	let visibilityObserver: IntersectionObserver | undefined;
	let volume = 0;
	// a native video file that failed to load (dead link, hotlink
	// protection) falls back to an external link
	let videoFailed = false;
	// iframe embeds mount their player only while visible
	let videoActivated = false;
	// whether the last pause was ours (scroll-out or overlay), so playback
	// can resume at the same position when the video becomes visible again
	let pausedByScroll = false;
	// last intersection ratio with the viewport, updated by the observer
	let lastRatio = 0;
	// feed videos are suppressed while the post overlay is open (the
	// overlay's own video plays)
	let overlaySuppressed = false;

	$: postAssertions = makePostAssertions(postView);
	$: videoFileUrl = postAssertions.videoFileUrl;
	$: embedVideoUrl = postAssertions.embedVideoUrl;
	// facade/fallback preview image: the post thumbnail, or — like phpBB's
	// media embed does — the youtube thumbnail for link posts without one
	$: facadeImageUrl =
		postView.post.thumbnail_url ??
		(embedVideoUrl?.includes('youtube-nocookie.com/embed/')
			? `https://i.ytimg.com/vi/${embedVideoUrl.split('/embed/')[1]?.split('?')[0]}/hqdefault.jpg`
			: undefined);
	// muted autoplay is what browsers allow without user interaction
	$: embedIframeSrc = withAutoplayParams(embedVideoUrl);

	function withAutoplayParams(url?: string) {
		if (!url) {
			return url;
		}
		try {
			const u = new URL(url);
			if (u.hostname.replace(/^www\./, '') === 'youtube-nocookie.com') {
				u.searchParams.set('autoplay', '1');
				u.searchParams.set('mute', '1');
				u.searchParams.set('playsinline', '1');
				// allows pause/resume via postMessage so the video keeps its
				// position when scrolled out and back in
				u.searchParams.set('enablejsapi', '1');
			} else if (u.pathname.startsWith('/videos/embed/')) {
				// peertube embeds (any fediverse instance host)
				u.searchParams.set('autoplay', '1');
				u.searchParams.set('muted', '1');
			}
			return u.toString();
		} catch (e) {
			return url;
		}
	}

	// youtube embeds can be paused/resumed via postMessage with their
	// position intact; other embeds (redgifs, ...) can only be unmounted
	$: canPauseEmbed = !!embedVideoUrl?.includes('youtube-nocookie.com/embed/');

	function sendYTCommand(func: 'pauseVideo' | 'playVideo') {
		iframeEl?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: [] }), '*');
	}

	function pauseEmbed() {
		if (canPauseEmbed) {
			sendYTCommand('pauseVideo');
			pausedByScroll = true;
		} else {
			deactivate();
		}
	}

	function resumeEmbedIfPaused() {
		if (videoActivated && canPauseEmbed && pausedByScroll) {
			sendYTCommand('playVideo');
			pausedByScroll = false;
		}
	}

	function activate() {
		videoActivated = true;
	}

	function deactivate() {
		// unmounting the iframe is the only way to stop embed players that
		// don't support commands (redgifs, ...); it restarts when scrolled
		// back into view
		videoActivated = false;
		pausedByScroll = false;
	}

	function recordVideoOverlayState(suppressed: boolean) {
		// Keep diagnostic reads out of the reactive statement below: mentioning
		// these variables there would change its Svelte dependency set.
		recordDiagnostic('video-overlay', {
			suppressed,
			activated: videoActivated,
			hasFile: !!videoFileUrl,
			hasEmbed: !!embedVideoUrl,
			ratio: lastRatio
		});
	}

	// feed videos stop while the post overlay is open and resume based on
	// their visibility once it closes (the overlay's own video is exempt)
	$: if (!inPostOverlay && browser) {
		overlaySuppressed = $postOverlayOpen;
		recordVideoOverlayState($postOverlayOpen);
		if ($postOverlayOpen) {
			videoEl?.pause();
			if (videoActivated) {
				pauseEmbed();
			}
		} else if (visibilityObserver && rootEl) {
			// re-observe to get a fresh IntersectionObserver callback with the
			// current visibility, resuming videos that are on screen
			visibilityObserver.unobserve(rootEl);
			visibilityObserver.observe(rootEl);
		}
	}

	// exactly one video plays at a time, coordinated globally (video-
	// coordinator): a video starts when it is fully visible and the
	// previously playing one has been scrolled (partially) out; both
	// keep their playback position
	const participant: VideoParticipant = {
		getRatio: () => lastRatio,
		isPlayable: () => !overlaySuppressed && !videoFailed && !!(videoFileUrl || embedVideoUrl),
		centerDistance: () => {
			if (!rootEl || !browser) {
				return Number.MAX_SAFE_INTEGER;
			}
			const rect = rootEl.getBoundingClientRect();
			return Math.abs(rect.top + rect.height / 2 - window.innerHeight / 2);
		},
		play: () => {
			recordDiagnostic('video-play', { activated: videoActivated, ratio: lastRatio, suppressed: overlaySuppressed });
			if (videoFileUrl) {
				if (videoEl?.paused) {
					videoEl.play().catch(() => {});
				}
			} else if (embedVideoUrl) {
				if (!videoActivated) {
					activate();
				} else {
					resumeEmbedIfPaused();
				}
			}
		},
		pause: () => {
			recordDiagnostic('video-pause', { activated: videoActivated, ratio: lastRatio, suppressed: overlaySuppressed });
			if (videoFileUrl) {
				videoEl?.pause();
			} else if (videoActivated) {
				pauseEmbed();
			}
		}
	};

	onMount(() => {
		if (!browser || typeof IntersectionObserver === 'undefined' || !rootEl) {
			return;
		}
		visibilityObserver = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					lastRatio = entry.intersectionRatio;
					recordDiagnostic('video-intersection', {
						ratio: entry.intersectionRatio,
						activated: videoActivated,
						suppressed: overlaySuppressed
					});
					if (entry.intersectionRatio === 0) {
						// fully out of view: stop; native videos and youtube
						// embeds keep their position, other embeds unmount
						if (videoFileUrl) {
							videoEl?.pause();
						} else if (videoActivated) {
							pauseEmbed();
						}
					} else {
						// let the coordinator decide who plays (this video
						// only starts once it is fully visible, pausing the
						// previously playing one if needed)
						coordinateVideos();
					}
				}
			},
			{ threshold: [0, FULLY_VISIBLE] }
		);
		visibilityObserver.observe(rootEl);
		registerVideo(participant);
	});

	onDestroy(() => {
		visibilityObserver?.disconnect();
		unregisterVideo(participant);
	});

	function onVolumeChange(e: Event) {
		volume = Number((e.target as HTMLInputElement).value);
		if (videoEl) {
			videoEl.volume = volume;
			videoEl.muted = volume === 0;
		}
	}

	async function togglePip() {
		try {
			if (document.pictureInPictureElement) {
				await document.exitPictureInPicture();
			} else if (videoEl) {
				await videoEl.requestPictureInPicture();
			}
		} catch (e) {
			console.error('PiP failed', e);
		}
	}
</script>
