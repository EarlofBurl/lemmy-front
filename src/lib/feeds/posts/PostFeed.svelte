<style lang="scss">
	.keyboard-selected {
		outline: 2px solid var(--sx-input-focus-color);
		outline-offset: -2px;
	}
	/* Keep the filter/sort bar visible while scrolling the feed. The virtual
		feed root carries the full scroll height so this sticky element never
		runs out of parent height when more posts are loaded. */
	.toolbar {
		position: sticky;
		top: 0;
		z-index: 30;
		box-sizing: border-box;
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		flex-wrap: wrap;
		background: var(--sx-gray-875);
	}
	.toolbar.top-feed,
	.toolbar.user-feed {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		flex-wrap: nowrap;
	}
	.top-feed-form,
	.user-feed-form {
		display: contents;
	}
	.toolbar-sort {
		grid-column: 1;
		grid-row: 1;
		justify-self: start;
		min-width: 0;
	}
	.listing-buttons,
	.type-buttons {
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
	.toolbar-layout {
		grid-column: 3;
		grid-row: 1;
		justify-self: end;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem;
	}
	@media (max-width: 700px) {
		.toolbar.top-feed,
		.toolbar.user-feed {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.toolbar-sort {
			grid-column: 1;
			grid-row: 1;
		}
		.toolbar-layout {
			grid-column: 2;
			grid-row: 1;
		}
		.listing-buttons,
		.type-buttons {
			grid-column: 1 / -1;
			grid-row: 2;
			justify-self: center;
		}
	}
</style>

<div class="post-feed f-1">
	<Stack dir="column" gap={1}>
		<div class="toolbar p-4" class:top-feed={feedType === 'top'} class:user-feed={feedType === 'user'}>
			<form
				method="GET"
				use:navigateOnChange
				bind:this={filterForm}
				class:top-feed-form={feedType === 'top'}
				class:user-feed-form={feedType === 'user'}
			>
				{#if feedType === 'top' || feedType === 'user'}
					{#if sortOptions}
						<div class="toolbar-sort">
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
						<div class="listing-buttons" role="group" aria-label="Listing">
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
						<div class="type-buttons" role="group" aria-label="Type">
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
					<section>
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
			<div class="toolbar-layout">
				<NsfwBlurToggle />
				<MiniPostLayoutSelector />
			</div>
		</div>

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
								use:markReadOnScroll={{ postView: contentView.view, store: cvStore, enabled: $markReadOnScrollSetting }}
								class:keyboard-selected={selectedIndex === index}
							>
								<PostLayout
									postView={contentView.view}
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
	import { tick } from 'svelte';
	import FeedNav from '$lib/FeedNav.svelte';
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

	async function selectListing(listing: string) {
		if (listing === selectedListing) {
			return;
		}
		selectedListing = listing;
		await tick();
		filterForm.dispatchEvent(new Event('change', { bubbles: true }));
	}

	async function selectType(type: string) {
		if (type === selectedType) {
			return;
		}
		selectedType = type;
		await tick();
		filterForm.dispatchEvent(new Event('change', { bubbles: true }));
	}
</script>
