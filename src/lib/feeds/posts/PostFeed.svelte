<style lang="scss">
	.keyboard-selected {
		outline: 2px solid var(--sx-input-focus-color);
		outline-offset: -2px;
	}
	.listing-buttons,
	.type-buttons {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-wrap: wrap;
		gap: 0.25rem;
	}
	.toolbar-layout {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem;
	}
</style>

<div class="post-feed f-1">
	<Stack dir="column" gap={1}>
		<FilterToolbar cl="p-4" sticky columns={feedType === 'top' || feedType === 'user' ? 'three' : 'two'}>
			<form method="GET" use:navigateOnChange bind:this={filterForm} class="filter-form">
				{#if feedType === 'top' || feedType === 'user'}
					{#if sortOptions}
						<div class="filter-start">
							<Select label="Post Sort" bind:value={selectedSort} name="sort" required>
								{#each sortOptions as opt}
									<option value={opt.value}>{opt.label}</option>
								{/each}
							</Select>
						</div>
					{/if}
					{#if feedType === 'top'}
						<input type="hidden" name="listing" value={selectedListing} />
					{:else}
						<input type="hidden" name="type" value={selectedType} />
					{/if}
					{#if listingOptions}
						<div class="filter-center listing-buttons" role="group" aria-label="Listing">
							{#each listingOptions as opt}
								<FilterButton
									data-listing={opt.value}
									disabled={opt.disabled}
									selected={selectedListing === opt.value}
									on:click={() => selectListing(opt.value)}
								>
									{opt.label}
								</FilterButton>
							{/each}
						</div>
					{/if}
					{#if typeOptions}
						<div class="filter-center type-buttons" role="group" aria-label="Type">
							{#each typeOptions as opt}
								<FilterButton
									data-type={opt.value}
									selected={selectedType === opt.value}
									on:click={() => selectType(opt.value)}
								>
									{opt.label}
								</FilterButton>
							{/each}
						</div>
					{/if}
				{:else}
					<section class="filter-start">
						<Stack gap={4} align="center" cl="f-wrap" dir="r">
							{#if typeOptions}
								<Select bind:value={selectedType} label="Type" name="type">
									{#each typeOptions as opt}
										<option value={opt.value}>{opt.label}</option>
									{/each}
								</Select>
							{/if}
							{#if listingOptions}
								<Select bind:value={selectedListing} label="Listing" name="listing">
									{#each listingOptions as opt}
										<option value={opt.value}>{opt.label}</option>
									{/each}
								</Select>
							{/if}
							{#if sortOptions}
								<Select label="Post Sort" bind:value={selectedSort} name="sort" required>
									{#each sortOptions as opt}
										<option value={opt.value}>{opt.label}</option>
									{/each}
								</Select>
							{/if}
						</Stack>
					</section>
				{/if}
			</form>
			<div class="filter-end toolbar-layout">
				<NsfwBlurToggle />
				<MiniPostLayoutSelector />
			</div>
		</FilterToolbar>

		<div class="p-2" class:layout-card={$postPreviewLayout === 'CARD'}>
			<!-- use this as a key so the feed resets when changing the view type, as
			all of the virtual feed sizing is invalid after the feed type changes -->
			{#key $postPreviewLayout}
				<VirtualFeed
					feedSize={$cvStore.length}
					on:more
					{endOfFeed}
					feedEndIcon="file-circle-xmark"
					feedEndMessage="No more posts!"
					loading={loadingContent}
					loadMoreFailed={loadingContentFailed}
					bind:viewportTopIndex
					bind:api={virtualFeedApi}
				>
					<svelte:fragment let:index>
						{@const contentView = $cvStore[index]}
						{@const lastOfList = index + 1 === $cvStore.length}
						{#if contentView.type === 'post'}
							<div
								use:markReadOnScroll={{
									postView: contentView.view,
									store: cvStore,
									enabled: $markReadOnScrollSetting,
									profileId
								}}
								class:keyboard-selected={selectedIndex === index}
							>
								<PostLayout
									postView={contentView.view}
									{profileId}
									on:overlay
									on:overlay-comments
									on:expand-content={onPostExpandContent}
									expandPostContent={postsWithInlineExpandedContent.has(contentView.view.post.id)}
									{lastOfList}
									bind:api={feedItemAPIs[index]}
								/>
							</div>
						{:else if contentView.type === 'comment'}
							<CommentLayout {lastOfList} keyboardSelected={selectedIndex === index}>
								<Comment
									{contentView}
									showPost
									postOP=""
									postLocked={contentView.view.post.locked}
									bind:api={feedItemAPIs[index]}
								/>
							</CommentLayout>
						{/if}
					</svelte:fragment>
				</VirtualFeed>
			{/key}
		</div>
	</Stack>
	<FeedNav on:refresh />
</div>

<script lang="ts">
	import { Stack, Select } from 'sheodox-ui';
	import FeedNav from '$lib/FeedNav.svelte';
	import FilterToolbar from '$lib/FilterToolbar.svelte';
	import { selectFilterAndNavigate } from '$lib/filter-navigation';
	import FilterButton from '$lib/FilterButton.svelte';
	import {
		NormalFeedTypeOptions,
		type FeedType,
		UserFeedTypeOptions,
		MainFeedListingOptions,
		postSortOptionsFor,
		UserSortOptions
	} from '$lib/feed-filters';
	import VirtualFeed from '$lib/VirtualFeed.svelte';
	import MiniPostLayoutSelector from './MiniPostLayoutSelector.svelte';
	import NsfwBlurToggle from './NsfwBlurToggle.svelte';
	import Comment from '$lib/comments/Comment.svelte';
	import { getContentViewStore } from '$lib/content-views';
	import { navigateOnChange } from '$lib/utils';
	import { profile } from '$lib/profiles/profiles';
	import PostLayout from './PostLayout.svelte';
	import { getSettingsContext } from '$lib/settings-context';
	import CommentLayout from './CommentLayout.svelte';
	import type { VirtualFeedAPI } from '$lib/virtual-feed';
	import type { PostLayoutAPI } from './post-utils';
	import type { CommentAPI } from '$lib/comments/comment-utils';
	import { markReadOnScroll } from './scroll-read';
	import { getSoftwareProfile, normalizeHost, softwareProfiles } from '$lib/piefed/software';

	export let isMyFeed = false;
	export let feedType: FeedType;
	export let profileId: string;
	export let loadingContent: boolean;
	export let loadingContentFailed: boolean;
	export let endOfFeed: boolean;
	export let selectedType: string;
	export let selectedListing: string;
	export let selectedSort: string;

	let filterForm: HTMLFormElement;
	const cvStore = getContentViewStore();
	const { postPreviewLayout, markReadOnScroll: markReadOnScrollSetting } = getSettingsContext();
	// which filters should be shown for this type of content
	$: softwareProfile = $softwareProfiles[normalizeHost($profile.instance)] ?? getSoftwareProfile($profile.instance);
	$: typeOptions = getTypeOptions(feedType);
	$: listingOptions = getListingOptions(feedType);
	$: sortOptions = getSortOptions(feedType, selectedType, softwareProfile.software === 'piefed');

	// forward up a couple things from the VirtualFeed, so PostsPage can handle hotkeys
	export let viewportTopIndex: number;
	export let virtualFeedApi: VirtualFeedAPI;
	export let selectedIndex: number | null = null;
	// APIs for each post or comment, exported back up for keyboard actions
	export let feedItemAPIs: (PostLayoutAPI | CommentAPI | undefined)[] = [];

	// cach which posts are expanded, so when they go out of the viewport,
	// we can restore the expanded state, and keep a consistent height if scroll back to
	const postsWithInlineExpandedContent = new Set<number>();

	function onPostExpandContent(e: CustomEvent<{ id: number; expanded: boolean }>) {
		e.detail.expanded
			? postsWithInlineExpandedContent.add(e.detail.id)
			: postsWithInlineExpandedContent.delete(e.detail.id);
	}

	function getTypeOptions(feedType: FeedType) {
		switch (feedType) {
			case 'top':
				return null;
			case 'user':
				return UserFeedTypeOptions(isMyFeed);

			default:
				return NormalFeedTypeOptions;
		}
	}

	function getListingOptions(feedType: FeedType) {
		switch (feedType) {
			case 'top':
				return MainFeedListingOptions($profile.loggedIn);

			default:
				return null;
		}
	}

	function getSortOptions(feedType: FeedType, selectedType: string, isPiefed: boolean) {
		if (feedType === 'user') {
			return UserSortOptions;
		}
		switch (selectedType) {
			// case 'Comments':
			// 	return CommentSortOptions;
			default:
				return postSortOptionsFor(isPiefed);
		}
	}

	function navigateFilters() {
		filterForm.dispatchEvent(new Event('change', { bubbles: true }));
	}

	function selectListing(listing: string) {
		return selectFilterAndNavigate(selectedListing, listing, (value) => (selectedListing = value), navigateFilters);
	}

	function selectType(type: string) {
		return selectFilterAndNavigate(selectedType, type, (value) => (selectedType = value), navigateFilters);
	}
</script>
