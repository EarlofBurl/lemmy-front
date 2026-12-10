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
</style>

<div class="post-video">
	{#if videoFileUrl}
		<video bind:this={videoEl} src={videoFileUrl} controls autoplay muted loop playsinline preload="metadata" />
		<div class="video-controls">
			<input type="range" min="0" max="1" step="0.05" value={volume} aria-label="Volume" on:input={onVolumeChange} />
			<button on:click={togglePip} title="Picture in Picture" aria-label="Picture in Picture">
				<Icon icon="window-restore" />
			</button>
		</div>
	{:else if embedVideoUrl}
		{#if videoActivated}
			<iframe
				src={embedIframeSrc}
				title={postView.post.name}
				allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
				allowfullscreen
			/>
		{:else}
			<!-- click-to-play facade; auto-activates when scrolled into view,
			     but only one iframe at a time so lists don't load dozens of
			     heavy embeds at once -->
			<button class="video-facade" bind:this={facadeEl} on:click|stopPropagation={activate}>
				{#if postView.post.thumbnail_url}
					<img src={postView.post.thumbnail_url} alt="" />
				{/if}
				<span class="play"><Icon icon="play" /></span>
				<span class="play-label">Play video</span>
			</button>
		{/if}
	{/if}
</div>

<script lang="ts" context="module">
	// limits how many iframe embeds are active (playing) at the same time
	const activeEmbeds = new Set<object>();
	const MAX_ACTIVE_EMBEDS = 1;
</script>

<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { browser } from '$app/environment';
	import type { PostView } from 'lemmy-js-client';
	import { Icon } from 'sheodox-ui';
	import { hasVideoExtension } from './post-utils';

	export let postView: PostView;

	let videoEl: HTMLVideoElement;
	let facadeEl: HTMLElement;
	let volume = 0;
	// iframe embeds start as a facade and activate on click or when scrolled
	// into view (only one at a time)
	let videoActivated = false;
	const embedToken = {};

	$: videoFileUrl = postView.post.url && hasVideoExtension(postView.post.url) ? postView.post.url : undefined;
	$: embedVideoUrl = postView.post.embed_video_url || undefined;
	// make youtube embeds use the privacy-enhanced host and start paused
	$: embedIframeSrc =
		embedVideoUrl?.includes('youtube.com') || embedVideoUrl?.includes('youtu.be')
			? embedVideoUrl
					.replace('youtube.com/embed/', 'www.youtube-nocookie.com/embed/')
					.replace(/([?&])autoplay=1/, '$1autoplay=0')
			: embedVideoUrl;

	function activate() {
		if (videoActivated) {
			return;
		}
		videoActivated = true;
		if (!videoFileUrl) {
			activeEmbeds.add(embedToken);
		}
	}

	let embedObserver: IntersectionObserver | undefined;

	onMount(() => {
		if (!browser || videoFileUrl || videoActivated || typeof IntersectionObserver === 'undefined' || !facadeEl) {
			return;
		}
		embedObserver = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (entry.isIntersecting && entry.intersectionRatio >= 0.6 && activeEmbeds.size < MAX_ACTIVE_EMBEDS) {
						activate();
						embedObserver?.disconnect();
					}
				}
			},
			{ threshold: [0.6] }
		);
		embedObserver.observe(facadeEl);
	});

	onDestroy(() => {
		embedObserver?.disconnect();
		activeEmbeds.delete(embedToken);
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
