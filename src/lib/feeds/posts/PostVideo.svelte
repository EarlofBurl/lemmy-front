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
		<iframe
			src={embedIframeSrc}
			title={postView.post.name}
			loading="lazy"
			allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
			allowfullscreen
		/>
	{/if}
</div>

<script lang="ts">
	import type { PostView } from 'lemmy-js-client';
	import { Icon } from 'sheodox-ui';
	import { hasVideoExtension } from './post-utils';

	export let postView: PostView;

	let videoEl: HTMLVideoElement;
	let volume = 0;

	$: videoFileUrl = postView.post.url && hasVideoExtension(postView.post.url) ? postView.post.url : undefined;
	$: embedVideoUrl = postView.post.embed_video_url || undefined;
	// make youtube embeds use the privacy-enhanced host and start paused
	$: embedIframeSrc =
		embedVideoUrl?.includes('youtube.com') || embedVideoUrl?.includes('youtu.be')
			? embedVideoUrl
					.replace('youtube.com/embed/', 'www.youtube-nocookie.com/embed/')
					.replace(/([?&])autoplay=1/, '$1autoplay=0')
			: embedVideoUrl;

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
