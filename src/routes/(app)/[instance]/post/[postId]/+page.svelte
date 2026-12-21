{#if data.postView}
	<Title title={data.postView.post.name} />
	<ContentViewProvider store={cvStore}>
		{@const content = $cvStore.at(0)}
		{#if content?.type === 'post'}
			{#key content.id}
				<PostPage
					postView={content.view}
					profileId={data.profileId}
					crossPosts={data.crossPosts}
					initialScrollToComments={$page.url.hash === '#comments'}
					centered
				/>
			{/key}
		{/if}
	</ContentViewProvider>
{:else}
	<Title title="Not Found" />
	<p>Post not found!</p>
{/if}

<script lang="ts">
	import PostPage from '$lib/PostPage.svelte';
	import Title from '$lib/Title.svelte';
	import { createContentViewStore, postViewToContentView } from '$lib/content-views.js';
	import ContentViewProvider from '$lib/ContentViewProvider.svelte';
	import { page } from '$app/stores';

	export let data;

	const cvStore = createContentViewStore();
	$: if (data.postView) {
		cvStore.set([postViewToContentView(data.postView)]);
	}
</script>
