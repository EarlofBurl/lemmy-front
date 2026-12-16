<Title title={nameAtInstance(communityView.community, communityView.community.title)} />
{#key data}
	<ContentViewProvider store={cvStore}>
		<PostsPage
			on:more={more}
			on:refresh={() => refresh(data, false)}
			feedType="community"
			{communityView}
			{moderators}
			{endOfFeed}
			selectedType={data.query.type}
			selectedListing={data.query.listing}
			selectedSort={data.query.sort}
			{loadingContent}
			{loadingContentFailed}
		/>
	</ContentViewProvider>
{/key}

<script lang="ts">
	import PostsPage from '$lib/feeds/posts/PostsPage.svelte';
	import { postCommentFeedLoader } from '$lib/post-loader.js';
	import ContentViewProvider from '$lib/ContentViewProvider.svelte';
	import type { PageData } from './$types';
	import Title from '$lib/Title.svelte';
	import { loadFeedData } from '$lib/feed-query';
	import { createContentViewStore } from '$lib/content-views';
	import { getCachedFeed, setCachedFeed, cachedFeedStart } from '$lib/feed-cache';
	import { syncReadStatesForCachedFeed } from '$lib/feeds/posts/scroll-read';
	import { filterContentViews } from '$lib/feed-filter';
	import { getSettingsContext } from '$lib/settings-context';
	import { get } from 'svelte/store';
	import { onDestroy } from 'svelte';
	import { nameAtInstance } from '$lib/nav-utils';
	import { getCommunityContext } from '$lib/community-context/community-context';

	export let data;
	$: communityView = data.communityRes.community_view;
	$: moderators = data.communityRes.moderators;

	const cvStore = createContentViewStore(),
		communityContext = getCommunityContext();

	const { postFilterKeywords } = getSettingsContext();

	$: communityContext.updateCommunity(data.communityRes);

	let loadingContent = false,
		loadingContentFailed = false,
		endOfFeed = false;

	let loader: ReturnType<typeof initFeed>;
	$: {
		refresh(data);
	}

	function refresh(d: PageData, useCache = true) {
		// the cache is only used when navigating to the feed, an explicit
		// refresh (button) always loads fresh data from the server
		const cached = useCache ? getCachedFeed(d.pageBaseUrl) : undefined;
		if (cached) {
			// restore the previous feed state (timeline persistence) instead of
			// reloading from scratch, paging continues after the cached items
			cvStore.set(cached.items);
			endOfFeed = cached.endOfFeed;
			loadingContent = false;
			loadingContentFailed = false;
			const { startPage, loadedIds } = cachedFeedStart(cached.items);
			loader = initFeed(d, startPage, loadedIds);
			// refresh read flags in the background so posts marked read on
			// another device show as read in the restored feed
			syncReadStatesForCachedFeed(
				{
					type: d.query.type,
					listing: d.query.listing,
					sort: d.query.sort,
					communityName: d.communityName
				},
				cached.items
			);
			return;
		}
		loader = initFeed(d);
		cvStore.clear();
		// load the first page of data
		more();
	}

	function initFeed(data: PageData, startPage = 1, loadedIds?: Set<number>) {
		if (communityView.blocked) {
			endOfFeed = true;
			return;
		}
		const newLoader = postCommentFeedLoader({
			type: data.query.type,
			startPage,
			loadedIds,
			queryFn: async (page: number) => {
				return await loadFeedData({
					page,
					listing: data.query.listing,
					sort: data.query.sort,
					type: data.query.type,
					communityName: data.communityName
				});
			}
		});

		loadingContent = false;
		loadingContentFailed = false;
		endOfFeed = false;

		return newLoader;
	}

	async function more() {
		if (endOfFeed || loadingContent || !loader) {
			return;
		}
		loadingContent = true;

		const qs = location.search;
		const feedData = (await loader.next()).value;
		if (qs === location.search) {
			loadingContentFailed = feedData.error;
			endOfFeed = feedData.endOfFeed;
			cvStore.append(filterContentViews(feedData.contentViews, $postFilterKeywords));
			setCachedFeed(data.pageBaseUrl, get(cvStore), endOfFeed);

			loadingContent = false;
		}
	}

	onDestroy(() => {
		setCachedFeed(data.pageBaseUrl, get(cvStore), endOfFeed);
	});
</script>
