{#if mode === 'list' && $postListLayoutContentPreview}
	{#if !hasVideo}
		<!-- the embed card duplicates the video when it is already embedded -->
		<PostEmbed {postView} preview reflectRead />
	{/if}
	<PostBody {postView} preview reflectRead dedupeEmbed />
{/if}

<script lang="ts">
	import type { PostView } from 'lemmy-js-client';
	import PostEmbed from '../PostEmbed.svelte';
	import PostBody from './PostBody.svelte';
	import { getSettingsContext } from '$lib/settings-context';
	import { makePostAssertions } from '../post-utils';

	export let mode: 'show' | 'list' = 'list';
	export let postView: PostView;

	const { postListLayoutContentPreview } = getSettingsContext();

	$: hasVideo = makePostAssertions(postView).has.video;
</script>
