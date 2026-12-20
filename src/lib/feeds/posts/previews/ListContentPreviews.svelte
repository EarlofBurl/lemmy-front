<style>
	.body-preview-click {
		cursor: pointer;
	}
</style>

{#if mode === 'list' && $postListLayoutContentPreview}
	{#if !hasVideo}
		<!-- the embed card duplicates the video when it is already embedded -->
		<PostEmbed {postView} preview reflectRead />
	{/if}
	<!-- clicking the text preview opens the post; links inside and text
	     selection are kept -->
	<div
		class="body-preview-click"
		role="button"
		tabindex="0"
		on:click={onBodyPreviewClick}
		on:keydown={onBodyPreviewKeydown}
	>
		<PostBody {postView} preview reflectRead dedupeEmbed />
	</div>
{/if}

<script lang="ts">
	import type { PostView } from 'lemmy-js-client';
	import { createEventDispatcher } from 'svelte';
	import PostEmbed from '../PostEmbed.svelte';
	import PostBody from './PostBody.svelte';
	import { getSettingsContext } from '$lib/settings-context';
	import { makePostAssertions } from '../post-utils';
	import { isElementEditable, isInteractiveElementBetween } from '$lib/utils';

	export let mode: 'show' | 'list' = 'list';
	export let postView: PostView;

	const dispatch = createEventDispatcher<{ overlay: number }>();

	const { postListLayoutContentPreview } = getSettingsContext();

	$: hasVideo = makePostAssertions(postView).has.video;

	function onBodyPreviewClick(e: MouseEvent) {
		// links in the body open their target, text selection is kept
		if ((e.target as HTMLElement).closest('a') || window.getSelection()?.toString()) {
			return;
		}
		dispatch('overlay', postView.post.id);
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
		dispatch('overlay', postView.post.id);
	}
</script>
