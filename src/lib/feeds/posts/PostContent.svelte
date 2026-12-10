<style>
	.embed-content {
		width: 60rem;
		max-width: 100%;
	}
	/* cap the post image like in the feed card, click opens the lightbox */
	.post-image-wrap {
		display: flex;
		justify-content: center;
		background: rgba(0, 0, 0, 0.25);
	}
	.post-image-wrap :global(img) {
		width: auto;
		max-width: 100%;
		max-height: 30rem;
		margin: 0 auto;
		object-fit: contain;
		cursor: zoom-in;
	}
</style>

<div class="embed-content f-column gap-2">
	{#if !hasVideo}
		<!-- the embed card is redundant when the video itself is embedded
		     above, showing it would duplicate the content -->
		<PostEmbed {postView} />
	{/if}
	{#if hasBody}
		<PostBody {postView} />
	{/if}
	<!-- no PostVideo here: the preview layout above (card/list) already
	     renders the video, rendering it again would show it twice -->
	{#if probablyImage && postView.post.url}
		<!-- not passing nsfw, it's handled by not showing the post contents
		by default when necessary, or the user has to click twice to see.
		also don't lazy load, as if it's expanded in the feed it has repercussions
		in the feed height, so images can't be lazy -->
		<div class="post-image-wrap">
			<Image src={postView.post.url} lazy={false} lightbox />
		</div>
	{/if}
</div>

<script lang="ts">
	import type { PostView } from 'lemmy-js-client';
	import PostBody from './previews/PostBody.svelte';
	import Image from '$lib/Image.svelte';
	import PostEmbed from './PostEmbed.svelte';
	import { hasImageExtension, makePostAssertions } from './post-utils';

	export let postView: PostView;

	$: postAssertions = makePostAssertions(postView);
	$: probablyImage = hasImageExtension(postView.post.url || '');
	$: hasVideo = postAssertions.has.video;
	$: hasBody = !!postView.post.body;
</script>
