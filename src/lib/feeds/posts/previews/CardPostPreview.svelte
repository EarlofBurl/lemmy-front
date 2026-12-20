<style lang="scss">
	article {
		width: var(--card-max-width, 50rem);
		max-width: 100%;
		margin: 0 auto;
		position: relative;
	}

	article:focus {
		outline: none;

		:global(.post-preview-card) {
			outline: 2px solid var(--sx-input-focus-color);
			outline-offset: 2px;
		}
	}
	article :global(.post-preview-card) {
		overflow: hidden;
		position: relative;
	}
	.post :global(.card) {
		overflow: hidden;
		border: 1px solid var(--sx-gray-transparent);
	}
	.background-glass {
		filter: blur(30px);
		position: absolute;
		inset: 0;
		overflow: hidden;
		opacity: 0.2;
		z-index: 0;
		:global(img) {
			object-fit: cover;
			height: 100%;
		}
	}
	:global(.sx-theme-light) .background-glass {
		opacity: 0.3;
	}
	article :global(.post-card-content) {
		position: relative;
		z-index: 1;
	}
	/* the text preview opens the post overlay on click, like the title does */
	.body-preview-click {
		cursor: pointer;
	}
	/* cap card image height like reddit/piefed do, click opens the lightbox
	   for the full-size image */
	.card-image {
		display: flex;
		justify-content: center;
		background: rgba(0, 0, 0, 0.25);
	}
	.card-image :global(img) {
		width: auto;
		max-width: 100%;
		max-height: 30rem;
		margin: 0 auto;
		object-fit: contain;
		cursor: zoom-in;
	}
</style>

<article class="post pb-4">
	<Stack dir="c" gap={2} cl="card post-preview-card">
		{#if $postCardLayoutFrostedGlassBackground && postAssertions.imageSrc && !postView.post.nsfw}
			<div class="background-glass" inert>
				<Image
					mode="thumbnail"
					src={postAssertions.imageSrc}
					thumbnailResolution={32}
					lazy={false}
					nsfw={$nsfwQuickBlur && postView.community.nsfw}
				/>
			</div>
		{/if}
		<Stack dir="c" gap={2} cl="post-card-content">
			<div class="responsive-text px-2 pt-2">
				<Stack dir="r" gap={1} align="start" justify="between" cl="f-wrap">
					<Stack dir="r" gap={1} align="center" cl="f-wrap">
						<slot name="creator" />
						to
						<slot name="community" />
					</Stack>

					<Stack dir="r" gap={1} align="start" cl="f-wrap">
						<PostTime {postView} />
					</Stack>
				</Stack>
			</div>

			<div class="px-2">
				<PostTitle {postView} on:overlay modeList={true} {supportsOverlay} />
			</div>

			{#if postAssertions.has.video}
				<div class="px-2">
					<PostVideo {postView} />
				</div>
			{:else if postAssertions.has.image}
				<div class="card-image">
					<CardPostImage {postView} />
				</div>
			{/if}

			{#if !postAssertions.has.video && (postView.post.embed_description || (postView.post.embed_title && mode === 'list'))}
				<div class="px-2">
					<PostEmbed {postView} reflectRead preview />
				</div>
			{:else if postAssertions.is.externalLink}
				<div class="px-2">
					<slot name="post-link" />
				</div>
			{/if}

			{#if mode === 'list' && postAssertions.has.body}
				<div class="px-2">
					<!-- clicking the text preview opens the post (image clicks stay
					     in the lightbox); links inside and text selection are kept -->
					<div
						class="body-preview-click"
						role="button"
						tabindex="0"
						on:click={onBodyPreviewClick}
						on:keydown={onBodyPreviewKeydown}
					>
						<PostBody {postView} preview reflectRead dedupeEmbed />
					</div>
				</div>
			{/if}
			<Stack dir="r" gap={2} align="center" justify="between" cl="px-2 pb-2">
				{#if $postCardLayoutLeftAlignedButtons}
					<slot name="vote-buttons" small={false} dir="row" />
				{/if}
				<Stack dir="r" gap={1} align="center" cl="responsive-text">
					<slot name="embed-expand" />
					<slot name="actions" />
				</Stack>
				{#if !$postCardLayoutLeftAlignedButtons}
					<slot name="vote-buttons" small={false} dir="row" />
				{/if}
			</Stack>
		</Stack>
	</Stack>
</article>

<script lang="ts">
	import { Stack } from 'sheodox-ui';
	import PostTitle from '../PostTitle.svelte';
	import CardPostImage from './CardPostImage.svelte';
	import PostVideo from '../PostVideo.svelte';
	import PostTime from '../PostTime.svelte';
	import { createEventDispatcher } from 'svelte';
	import type { PostView } from 'lemmy-js-client';
	import { makePostAssertions } from '../post-utils';
	import { isElementEditable, isInteractiveElementBetween } from '$lib/utils';
	import PostBody from './PostBody.svelte';
	import PostEmbed from '../PostEmbed.svelte';
	import { getSettingsContext } from '$lib/settings-context';
	import Image from '$lib/Image.svelte';

	const dispatch = createEventDispatcher<{
		overlay: number;
		'expand-content': { id: number; expanded: boolean };
	}>();

	function dispatchOverlay() {
		dispatch('overlay', postView.post.id);
	}

	function onBodyPreviewClick(e: MouseEvent) {
		// links in the body open their target, text selection is kept
		if ((e.target as HTMLElement).closest('a') || window.getSelection()?.toString()) {
			return;
		}
		dispatchOverlay();
	}

	function onBodyPreviewKeydown(e: KeyboardEvent) {
		if (e.defaultPrevented || (e.key !== 'Enter' && e.key !== ' ')) {
			return;
		}
		const target = e.target as HTMLElement;
		if (isElementEditable(target) || isInteractiveElementBetween(e.currentTarget as HTMLElement, target, false)) {
			return;
		}
		e.preventDefault();
		dispatchOverlay();
	}

	export let postView: PostView;
	export let supportsOverlay = true;
	export let mode: 'show' | 'list' = 'list';

	const { postCardLayoutLeftAlignedButtons, postCardLayoutFrostedGlassBackground, nsfwQuickBlur } =
		getSettingsContext();

	$: postAssertions = makePostAssertions(postView);
</script>
