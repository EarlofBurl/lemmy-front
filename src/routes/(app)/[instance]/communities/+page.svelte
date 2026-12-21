<style>
	.communities-listing {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-wrap: wrap;
		gap: 0.25rem;
		min-width: 0;
	}
	.communities-search {
		min-width: 0;
		white-space: nowrap;
	}
	.communities-search-mobile {
		display: none;
	}
	@media (max-width: 700px) {
		.communities-search-desktop {
			display: none;
		}
		.communities-search-mobile {
			display: inline;
		}
	}
</style>

<Title title="Communities" />
<Layout size="medium">
	<h1 class="px-2 mb-0">Communities</h1>

	<FilterToolbar cl="p-4">
		<form method="GET" use:navigateOnChange bind:this={formEl} class="filter-form">
			<div class="filter-start communities-sort">
				<Select label="Sort" value={data.query.sort} name="sort" required>
					{#each PostSortOptions as opt}
						<option value={opt.value}>{opt.label}</option>
					{/each}
				</Select>
			</div>
			<!-- The responsive variants keep keyboard focus in visual order at each breakpoint. -->
			<a
				href="/{$profile.instance}/search?type=Communities"
				class="filter-end communities-search communities-search-mobile inline-link"
			>
				Search Communities
			</a>
			<input type="hidden" name="listing" value={selectedListing} />
			<div class="filter-center communities-listing" role="group" aria-label="Listing">
				{#each ListingOptions(loggedIn) as opt}
					<FilterButton
						data-listing={opt.value}
						selected={selectedListing === opt.value}
						on:click={() => selectListing(opt.value)}
					>
						{opt.label}
					</FilterButton>
				{/each}
			</div>
		</form>
		<a
			href="/{$profile.instance}/search?type=Communities"
			class="filter-end communities-search communities-search-desktop inline-link"
		>
			Search Communities
		</a>
	</FilterToolbar>

	<ContentViewProvider store={cvStore}>
		<VirtualFeed
			on:more={more}
			feedSize={$cvStore.length}
			{endOfFeed}
			loadMoreFailed={loadingContentFailed}
			loading={loadingContent}
			feedEndMessage="No more communities"
			feedEndIcon="users-slash"
		>
			<svelte:fragment let:index>
				{@const cv = $cvStore[index]}
				{#if cv.type === 'community'}
					{#key cv.view.community.actor_id}
						<CommunityCard communityView={cv.view} />
					{/key}
				{/if}
			</svelte:fragment>
		</VirtualFeed>
	</ContentViewProvider>
</Layout>

<script lang="ts">
	import { Select, Layout } from 'sheodox-ui';
	import FilterButton from '$lib/FilterButton.svelte';
	import FilterToolbar from '$lib/FilterToolbar.svelte';
	import { selectFilterAndNavigate } from '$lib/filter-navigation';
	import CommunityCard from '$lib/CommunityCard.svelte';
	import { ListingOptions, PostSortOptions } from '$lib/feed-filters';
	import VirtualFeed from '$lib/VirtualFeed.svelte';
	import type { CommunityView } from 'lemmy-js-client';
	import { feedLoader } from '$lib/post-loader';
	import type { PageData } from './$types';
	import Title from '$lib/Title.svelte';
	import { communityViewToContentView, createContentViewStore } from '$lib/content-views';
	import ContentViewProvider from '$lib/ContentViewProvider.svelte';
	import { navigateOnChange } from '$lib/utils';
	import { profile } from '$lib/profiles/profiles';

	$: client = $profile.client;
	$: loggedIn = $profile.loggedIn;

	export let data;

	$: selectedListing = data.query.listing as string;

	let formEl: HTMLFormElement;

	const cvStore = createContentViewStore();

	let loadingContent = false,
		loadingContentFailed = false,
		endOfFeed = false,
		loader: ReturnType<typeof initFeed>;

	$: {
		loader = initFeed(data);
		cvStore.clear();
		// load the first page of data
		more();
	}

	function navigateFilters() {
		formEl.dispatchEvent(new Event('change', { bubbles: true }));
	}

	function selectListing(listing: string) {
		return selectFilterAndNavigate(selectedListing, listing, (value) => (selectedListing = value), navigateFilters);
	}

	let loadedCommunityIds = new Set<number>();

	function initFeed(data: PageData) {
		const newLoader = feedLoader<CommunityView[]>(
			async (page) => {
				return await client
					.listCommunities({
						page,
						limit: 50,
						type_: data.query.listing,
						sort: data.query.sort
					})
					.then((res) => res.communities);
			},
			(res) => res.length
		);

		loadingContent = false;
		loadingContentFailed = false;
		endOfFeed = false;
		loadedCommunityIds = new Set<number>();

		return newLoader;
	}

	async function more() {
		if (endOfFeed || loadingContent) {
			return;
		}
		loadingContent = true;

		const qs = location.search;
		const more = (await loader.next()).value;
		if (qs === location.search) {
			loadingContentFailed = more.error;
			endOfFeed = more.endOfFeed;

			if (more.response) {
				const newPage = more.response.filter((com) => {
					return !loadedCommunityIds.has(com.community.id);
				});
				newPage.forEach((com) => loadedCommunityIds.add(com.community.id));
				cvStore.append(newPage.map(communityViewToContentView));
			}
			loadingContent = false;
		}
	}
</script>
