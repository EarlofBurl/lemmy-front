<style>
	.communities-toolbar {
		box-sizing: border-box;
		width: 100%;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: center;
		gap: 1rem;
	}
	.communities-filter-form {
		display: contents;
	}
	.communities-sort {
		grid-column: 1;
		grid-row: 1;
		justify-self: start;
		min-width: 0;
	}
	.communities-listing {
		grid-column: 2;
		grid-row: 1;
		justify-self: center;
		display: flex;
		align-items: center;
		justify-content: center;
		flex-wrap: wrap;
		gap: 0.25rem;
		min-width: 0;
	}
	.communities-search {
		grid-column: 3;
		grid-row: 1;
		justify-self: end;
		min-width: 0;
		white-space: nowrap;
	}
	.communities-search-mobile {
		display: none;
	}
	@media (max-width: 700px) {
		.communities-toolbar {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.communities-sort {
			grid-column: 1;
			grid-row: 1;
		}
		.communities-search {
			grid-column: 2;
			grid-row: 1;
		}
		.communities-search-desktop {
			display: none;
		}
		.communities-search-mobile {
			display: inline;
		}
		.communities-listing {
			grid-column: 1 / -1;
			grid-row: 2;
			justify-self: center;
		}
	}
	@media (max-width: 400px) {
		.communities-sort {
			grid-column: 1 / -1;
			grid-row: 1;
		}
		.communities-search {
			grid-column: 1 / -1;
			grid-row: 2;
			justify-self: end;
		}
		.communities-listing {
			grid-column: 1 / -1;
			grid-row: 3;
		}
	}
</style>

<Title title="Communities" />
<Layout size="medium">
	<h1 class="px-2 mb-0">Communities</h1>

	<div class="communities-toolbar p-4">
		<form method="GET" use:navigateOnChange bind:this={formEl} class="communities-filter-form">
			<div class="communities-sort">
				<Select label="Sort" value={data.query.sort} name="sort" required>
					{#each PostSortOptions as opt}
						<option value={opt.value}>{opt.label}</option>
					{/each}
				</Select>
			</div>
			<!-- The responsive variants keep keyboard focus in visual order at each breakpoint. -->
			<a
				href="/{$profile.instance}/search?type=Communities"
				class="communities-search communities-search-mobile inline-link"
			>
				Search Communities
			</a>
			<input type="hidden" name="listing" value={selectedListing} />
			<div class="communities-listing" role="group" aria-label="Listing">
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
			class="communities-search communities-search-desktop inline-link"
		>
			Search Communities
		</a>
	</div>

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
	import { tick } from 'svelte';
	import FilterButton from '$lib/FilterButton.svelte';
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

	async function selectListing(listing: string) {
		if (listing === selectedListing) {
			return;
		}
		selectedListing = listing;
		await tick();
		formEl.dispatchEvent(new Event('change', { bubbles: true }));
	}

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

		return newLoader;
	}

	const loadedCommunityIds = new Set<number>();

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
				cvStore.append(newPage.map(communityViewToContentView));
			}
			loadingContent = false;
		}
	}
</script>
