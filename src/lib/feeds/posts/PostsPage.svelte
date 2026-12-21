<style lang="scss">
	$sidebarWidth: 30rem;

	aside {
		width: #{$sidebarWidth};
		padding: 1rem;
		overflow: auto;
		border-left: 1px solid var(--sx-gray-transparent-light);
	}
	.sidebar-hidden aside {
		display: none;
	}
	.sidebar-visible .posts-page-content {
		width: calc(100% - #{$sidebarWidth});
	}
	.feed-column {
		overflow: auto;
		height: calc(100vh - var(--app-header-height));
		position: relative;
	}
	.feed-column-feed {
		flex: 1;
		flex-basis: 300px;
	}
	.feed-column-post {
		border-left: 2px solid var(--sx-gray-transparent-light);
		flex: 3;
	}
	.posts-page-content {
		width: 100%;
	}
</style>

<div
	class="posts-page f-row"
	class:sidebar-hidden={!$sidebarVisible || viewingInColumn}
	class:sidebar-visible={$sidebarVisible && !viewingInColumn}
>
	<div class="posts-page-content">
		<Stack dir="r" gap={2}>
			<!-- need to focus because this is the main scrollable area, otherwise it's
			not possible to immediately scroll with keyboard, also want to handle hotkeys for convenience -->
			<!-- svelte-ignore a11y-no-noninteractive-tabindex -->
			<!-- svelte-ignore a11y-no-static-element-interactions -->
			<div
				class="feed-column feed-column-feed virtual-feed-scroll-container default-focus-area"
				tabindex={0}
				use:focus
				bind:this={feedColumnEl}
				on:keydown={onFeedKeydown}
				on:wheel={onFeedUserIntent}
				on:pointerdown={onFeedUserIntent}
				on:touchstart={onFeedUserIntent}
			>
				<ContentViewProvider store={cvHeaderStore}>
					{#each $cvHeaderStore as contentView}
						{#if contentView.type === 'community'}
							<CommunityHeader {contentView} />
						{:else if contentView.type === 'person'}
							<UserHeader {contentView} />
						{/if}
					{/each}
				</ContentViewProvider>
				<PostFeed
					{feedType}
					{profileId}
					on:more
					on:refresh={onFeedRefresh}
					on:overlay={onOverlay}
					on:overlay-comments={onOverlayComments}
					{endOfFeed}
					{isMyFeed}
					{selectedSort}
					{selectedListing}
					{selectedType}
					{loadingContent}
					{loadingContentFailed}
					bind:viewportTopIndex
					bind:virtualFeedApi
					bind:feedItemAPIs
					{selectedIndex}
				/>
			</div>
			{#if feedAdjacentPostView?.type === 'post' && $feedLayout === 'COLUMNS'}
				<div class="feed-column feed-column-post f-column">
					{#key feedAdjacentPostView.id}
						<PostPage
							postView={feedAdjacentPostView.view}
							{profileId}
							initialScrollToComments={scrollToCommentsOnOpen}
							{commentsScrollRequest}
							closeable
							on:close={closeOverlay}
						/>
					{/key}
				</div>
			{/if}
		</Stack>
	</div>

	{#if !feedAdjacentPostView || $feedLayout !== 'COLUMNS'}
		<aside class="feed-column">
			<slot name="sidebar" />
			{#if communityView && moderators}
				<CommunitySidebar communityName={nameAtInstance(communityView.community)} />

				<hr class="my-8" />
			{/if}
			<InstanceSidebar />
		</aside>
	{/if}
</div>

{#if feedAdjacentPostView?.type === 'post' && $feedLayout === 'OVERLAY'}
	<OverlayPost
		postView={feedAdjacentPostView.view}
		{profileId}
		initialScrollToComments={scrollToCommentsOnOpen}
		{commentsScrollRequest}
		on:close={closeOverlay}
	/>
{/if}

<script lang="ts">
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { createEventDispatcher, onDestroy, onMount, tick } from 'svelte';
	import { derived } from 'svelte/store';
	import { getSavedFeedScroll, saveFeedScroll } from '$lib/feed-cache';
	import { Stack, focus } from 'sheodox-ui';
	import PostFeed from '$lib/feeds/posts/PostFeed.svelte';
	import InstanceSidebar from '$lib/instance/InstanceSidebar.svelte';
	import OverlayPost from '$lib/OverlayPost.svelte';
	import { closeOverlayBeforeNavigation, postOverlayOpen, resetPostOverlay } from '$lib/feeds/posts/post-overlay';
	import { diagnosticRouteKind, recordDiagnostic } from '$lib/freeze-diagnostics';
	import type { CommunityModeratorView, CommunityView, PersonView } from 'lemmy-js-client';
	import CommunitySidebar from '$lib/CommunitySidebar.svelte';
	import CommunityHeader from './CommunityHeader.svelte';
	import UserHeader from './UserHeader.svelte';
	import type { FeedType } from '$lib/feed-filters';
	import { getSettingsContext, type FeedLayout } from '$lib/settings-context';
	import PostPage from '$lib/PostPage.svelte';
	import {
		communityViewToContentView,
		createContentViewStore,
		getContentViewStore,
		personViewToContentView,
		type ContentView
	} from '$lib/content-views';
	import ContentViewProvider from '$lib/ContentViewProvider.svelte';
	import { profile } from '$lib/profiles/profiles';
	import {
		ensureSelectionIndex,
		isNativeScrollKey,
		nextSelectionIndex,
		normalizeSelectionIndex,
		type VirtualFeedAPI
	} from '$lib/virtual-feed';
	import { isElementEditable, isInteractiveElementBetween } from '$lib/utils';
	import type { PostLayoutAPI } from './post-utils';
	import type { CommentAPI } from '$lib/comments/comment-utils';
	import { getPostPath, nameAtInstance } from '$lib/nav-utils';
	import { findHotkeyAction } from '$lib/hotkeys';

	export let feedType: FeedType;
	export let profileId: string;
	export let pageBaseUrl: string;
	export let resetScrollOnProfileChange = false;
	export let loadingContent: boolean;
	export let loadingContentFailed: boolean;
	export let communityView: CommunityView | null = null;
	export let moderators: CommunityModeratorView[] | null = null;
	export let personView: PersonView | null = null;
	export let endOfFeed: boolean;
	export let selectedType: string; // default  'posts';
	export let selectedListing: string; // default 'local';
	export let selectedSort: string; // default 'Hot';

	const { sidebarVisible, feedLayout: feedLayoutSetting, navigationHotkeys } = getSettingsContext();

	const cvStore = getContentViewStore();
	const dispatch = createEventDispatcher<{ refresh: void }>();

	const cvHeaderStore = createContentViewStore();
	cvHeaderStore.clear();
	const cvs: ContentView[] = [];

	let feedColumnEl: HTMLElement;
	let scrollSaveEnabled = false;
	let scrollDirty = false;
	// PostFeed's VirtualFeed api and viewport top, needed to handle hotkeys
	let viewportTopIndex: number, virtualFeedApi: VirtualFeedAPI;
	let feedItemAPIs: (PostLayoutAPI | CommentAPI | undefined)[] = [];
	let selectedIndex: number | null = null;

	$: selectedIndex = normalizeSelectionIndex(selectedIndex, $cvStore.length);

	function clearSelection() {
		selectedIndex = null;
	}

	function markFeedUserIntent() {
		if (feedColumnEl && $cvStore.length > 0) {
			// Intent enables observation, but only a resulting scroll event marks
			// the position dirty; a plain click must not overwrite a saved offset.
			scrollSaveEnabled = true;
		}
	}

	function onFeedUserIntent() {
		clearSelection();
		markFeedUserIntent();
	}

	function onFeedRefresh() {
		clearSelection();
		dispatch('refresh');
	}

	function ensureSelection(): number | null {
		selectedIndex = ensureSelectionIndex(selectedIndex, viewportTopIndex ?? -1, $cvStore.length);
		return selectedIndex;
	}

	function moveSelection(delta: number) {
		const nextIndex = nextSelectionIndex(selectedIndex, viewportTopIndex ?? -1, delta, $cvStore.length);
		if (nextIndex === null) {
			return;
		}
		selectedIndex = nextIndex;
		feedColumnEl?.focus({ preventScroll: true });
		virtualFeedApi?.scrollToIndex(nextIndex);
	}

	function runFeedItemAction(action: 'upvoteItem' | 'downvoteItem' | 'saveItem') {
		const index = ensureSelection();
		const api = index === null ? undefined : feedItemAPIs[index];
		feedColumnEl?.focus({ preventScroll: true });
		if (action === 'upvoteItem') {
			void api?.upvote();
		} else if (action === 'downvoteItem') {
			void api?.downvote();
		} else {
			void api?.save();
		}
	}

	function onFeedKeydown(e: KeyboardEvent) {
		if (e.defaultPrevented || isElementEditable(e.target as HTMLElement)) {
			return;
		}
		markFeedUserIntent();
		const action = findHotkeyAction($navigationHotkeys, 'feed', e);
		if (!action) {
			if (isNativeScrollKey(e.key)) {
				clearSelection();
			}
			return;
		}
		// Let focused links, buttons, and role=button elements handle their own activation keys.
		if ((e.key === 'Enter' || e.key === ' ') && isInteractiveElementBetween(feedColumnEl, e.target as HTMLElement)) {
			return;
		}

		e.preventDefault();
		switch (action) {
			case 'nextItem':
				moveSelection(1);
				break;
			case 'previousItem':
				moveSelection(-1);
				break;
			case 'openPost': {
				const index = ensureSelection();
				const post = index === null ? undefined : $cvStore[index];
				if (post?.type === 'post') {
					void openPostAdjacent(post.id);
				}
				break;
			}
			case 'upvoteItem':
			case 'downvoteItem':
			case 'saveItem':
				runFeedItemAction(action);
				break;
			default:
				break;
		}
	}

	$: viewingInColumn = !!feedAdjacentPostView && $feedLayout === 'COLUMNS';

	if (communityView) {
		cvs.push(communityViewToContentView(communityView));
	}
	if (personView) {
		cvs.push(personViewToContentView(personView));
	}

	cvHeaderStore.set(cvs);

	const feedLayout = derived([feedLayoutSetting], ([layout]): FeedLayout => {
		// non-auto layouts should use their desired layout regardless
		if (layout !== 'AUTO') {
			return layout;
		}

		// AUTO always uses the centered overlay, so attention doesn't jump
		// between center and the side column (COLUMNS can still be picked
		// explicitly in the feed layout settings)
		return 'OVERLAY';
	});

	$: isMyFeed = personView ? personView.person.local && personView.person.name === $profile.username : false;

	let feedAdjacentPostViewId: null | number = null;
	let scrollToCommentsOnOpen = false;
	let commentsScrollRequest = 0;
	let overlayProfileId = profileId;
	$: feedAdjacentPostView = $cvStore.find((cv) => cv.id === feedAdjacentPostViewId);

	async function openPostAdjacent(postId: number, scrollToComments = false) {
		scrollToCommentsOnOpen = scrollToComments;
		if (scrollToComments) {
			commentsScrollRequest += 1;
		}
		if ($feedLayout === 'REDIRECT') {
			goto(getPostPath($profile.instance, postId, scrollToComments));
			return;
		}
		feedAdjacentPostViewId = postId;
		postOverlayOpen.set(true);
	}

	async function onOverlay(e: CustomEvent<number>) {
		openPostAdjacent(e.detail);
	}

	async function onOverlayComments(e: CustomEvent<number>) {
		openPostAdjacent(e.detail, true);
	}

	function resetOverlayState() {
		feedAdjacentPostViewId = null;
		scrollToCommentsOnOpen = false;
		resetPostOverlay();
	}

	function closeOverlay() {
		resetOverlayState();
		feedColumnEl.focus();
	}

	$: if (overlayProfileId !== profileId) {
		overlayProfileId = profileId;
		if (feedAdjacentPostViewId !== null) {
			resetOverlayState();
		}
	}

	beforeNavigate((navigation) => {
		// The destination route starts loading after this callback. Close first so
		// its overlay, scroll lock and post requests cannot overlap profile/settings/help loads.
		closeOverlayBeforeNavigation(
			feedAdjacentPostViewId,
			() =>
				recordDiagnostic('overlay-navigation-close', {
					type: navigation.type,
					to: diagnosticRouteKind(navigation.to?.url ?? undefined)
				}),
			closeOverlay
		);
	});

	afterNavigate(() => {
		clearSelection();
		// Fallback for any navigation path that did not run the before hook.
		if (feedAdjacentPostViewId !== null) {
			closeOverlay();
		}
	});

	// timeline persistence: save the feed's scroll position per profile and URL
	// and restore it when coming back to this feed, so the user lands where they
	// left off without carrying another account's position into the new feed.
	let scrollRestored = false;
	let scrollSaveTimeout: ReturnType<typeof setTimeout> | undefined;
	let scrollRestoreTimeout: ReturnType<typeof setTimeout> | undefined;
	let scrollProfileId = profileId;
	let scrollUrl = new URL(pageBaseUrl, $page.url.origin);
	let scrollGeneration = 0;
	let scrollResetProfileId: string | null = null;

	function scrollUrlKey(url: URL): string {
		return url.pathname + url.search;
	}

	function saveCurrentFeedScroll() {
		if (feedColumnEl) {
			saveFeedScroll(scrollUrl, feedColumnEl.scrollTop, scrollProfileId);
		}
	}

	// clear() runs before Svelte patches the DOM. Capture a user-modified old
	// position here, while its scrollTop is still intact, and suppress the
	// clamping scroll events caused by removing the old items.
	const unsubscribeScrollStore = cvStore.subscribe((views) => {
		if (views.length > 0) {
			return;
		}
		if (scrollDirty) {
			saveCurrentFeedScroll();
		}
		scrollSaveEnabled = false;
		scrollDirty = false;
		clearTimeout(scrollSaveTimeout);
		clearTimeout(scrollRestoreTimeout);
		scrollGeneration += 1;
	});

	function onScrollContextChange(nextProfileId: string, nextPageBaseUrl: string, resetForProfile: boolean) {
		const nextUrl = new URL(nextPageBaseUrl, $page.url.origin);
		const profileChanged = nextProfileId !== scrollProfileId;
		const urlChanged = scrollUrlKey(nextUrl) !== scrollUrlKey(scrollUrl);
		// The reset flag also covers a keyed remount, where the new component has
		// no previous local profile value to compare against.
		const resetProfile = resetForProfile && scrollResetProfileId !== nextProfileId;
		if (resetProfile) {
			scrollResetProfileId = nextProfileId;
		}
		if (!profileChanged && !urlChanged && !resetProfile) {
			return;
		}

		// Save under the old capture before replacing it. If clear() already did
		// this synchronously, scrollDirty is false and must not save a clamped value.
		if (scrollDirty) {
			saveCurrentFeedScroll();
		}
		scrollSaveEnabled = false;
		scrollDirty = false;
		clearTimeout(scrollSaveTimeout);
		clearTimeout(scrollRestoreTimeout);
		scrollGeneration += 1;
		scrollProfileId = nextProfileId;
		scrollUrl = nextUrl;
		scrollRestored = profileChanged || resetProfile;
		if ((profileChanged || resetProfile) && feedColumnEl) {
			// An account switch always starts at the top; a plain URL navigation
			// keeps the existing per-URL restore behavior below.
			feedColumnEl.scrollTop = 0;
		}
	}

	// Use profile and URL from committed page data, not the immediately changed
	// stores: until invalidation commits, the visible feed still belongs to the
	// old account/query and its scroll offset must stay under that old key.
	$: onScrollContextChange(profileId, pageBaseUrl, resetScrollOnProfileChange);

	function restoreFeedScroll() {
		if (scrollRestored || !feedColumnEl) {
			return;
		}
		if (scrollSaveEnabled) {
			// The user interacted before the deferred restore ran; never pull them
			// back to an older position afterwards.
			scrollRestored = true;
			return;
		}
		const generation = scrollGeneration,
			url = scrollUrl,
			profileId = scrollProfileId;
		scrollRestored = true;
		const saved = getSavedFeedScroll(url, profileId);
		if (saved !== null && saved > 0) {
			feedColumnEl.scrollTop = saved;
			// re-apply shortly after, once the virtual feed measured real item heights
			scrollRestoreTimeout = setTimeout(() => {
				if (generation === scrollGeneration && feedColumnEl && !scrollSaveEnabled) {
					feedColumnEl.scrollTop = saved;
				}
			}, 500);
		}
	}

	// restore once feed content is rendered (cached feeds render immediately)
	$: if (!scrollRestored && feedColumnEl && $cvStore.length > 0) {
		const generation = scrollGeneration;
		tick().then(() => {
			if (generation === scrollGeneration) {
				restoreFeedScroll();
			}
		});
	}

	function onFeedScroll() {
		if (!feedColumnEl || !scrollSaveEnabled) {
			return;
		}
		scrollDirty = true;
		const generation = scrollGeneration,
			url = scrollUrl,
			profileId = scrollProfileId;
		clearTimeout(scrollSaveTimeout);
		scrollSaveTimeout = setTimeout(() => {
			if (
				generation === scrollGeneration &&
				scrollSaveEnabled &&
				scrollDirty &&
				profileId === scrollProfileId &&
				scrollUrlKey(url) === scrollUrlKey(scrollUrl) &&
				feedColumnEl
			) {
				saveFeedScroll(url, feedColumnEl.scrollTop, profileId);
			}
		}, 200);
	}

	onMount(() => {
		feedColumnEl?.addEventListener('scroll', onFeedScroll, { passive: true });
	});

	onDestroy(() => {
		if (feedAdjacentPostViewId !== null) {
			resetOverlayState();
		}
		unsubscribeScrollStore();
		feedColumnEl?.removeEventListener('scroll', onFeedScroll);
		clearTimeout(scrollSaveTimeout);
		clearTimeout(scrollRestoreTimeout);
		scrollGeneration += 1;
		if (scrollDirty) {
			saveCurrentFeedScroll();
		}
	});
</script>
