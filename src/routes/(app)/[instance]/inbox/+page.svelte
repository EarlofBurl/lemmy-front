<style lang="scss">
	.inbox-page {
		position: relative;
		min-width: 0;
		min-height: 0;
		flex: 1;
		overflow: auto;
	}
	.inbox-filters,
	.inbox-actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		min-width: 0;
	}
	.inbox-filters {
		justify-content: flex-start;
		gap: 1rem;
	}
	.inbox-actions {
		justify-content: center;
		gap: 0.25rem;
	}
	.inbox-actions :global(.button),
	.inbox-mark-read :global(.button) {
		margin: 0;
		white-space: nowrap;
	}
	.inbox-content {
		min-width: 0;
	}
	.upvotes-hint {
		opacity: 0.7;
		font-size: 0.9rem;
		margin: 0.25rem 0;
	}
</style>

<Title title="Inbox" />

<!-- Focus the main scroll area so keyboard scrolling works immediately. -->
<!-- svelte-ignore a11y-no-noninteractive-tabindex -->
<div class="inbox-page f-1 virtual-feed-scroll-container default-focus-area" tabindex={0} use:focus>
	<h1>Inbox</h1>
	<Stack dir="column" gap={1}>
		<FilterToolbar cl="p-4" sticky columns={upvotesMode ? 'one' : 'three'}>
			<form method="GET" use:navigateOnChange bind:this={formEl} class="filter-form">
				<div class="filter-start inbox-filters">
					<div class="inbox-listing">
						<Select name="listing" value={listing} label="Listing">
							{#each availableInboxListings as opt}
								<option value={opt.value}>{opt.label}</option>
							{/each}
						</Select>
					</div>
					{#if !upvotesMode}
						<div class="inbox-sort">
							<Select label="Sort" name="sort" required value={data.query.sort}>
								{#each InboxSortOptions as opt}
									<option value={opt.value}>{opt.label}</option>
								{/each}
							</Select>
						</div>
					{/if}
				</div>
				{#if !upvotesMode}
					<input type="hidden" name="type" value={queryType} />
					<div class="filter-center inbox-actions" role="group" aria-label="Message status">
						{#each InboxTypes as opt}
							<FilterButton
								data-inbox-type={opt.value}
								selected={queryType === opt.value}
								on:click={() => selectType(opt.value)}
							>
								{opt.label}
							</FilterButton>
						{/each}
					</div>
					<div class="filter-end inbox-mark-read">
						<BusyButton
							type="button"
							cl="button secondary mark-all-read"
							busy={$markAllReadState.busy}
							on:click={$markAllReadState.submit}
							disabled={$unreadCount === 0 && unreadMilestoneCount === 0}>Mark All As Read</BusyButton
						>
					</div>
				{/if}
			</form>
		</FilterToolbar>
		<div class="inbox-content">
			{#if upvotesMode}
				<Stack dir="c" gap={2} cl="p-2">
					<p class="upvotes-hint">
						Upvote milestones of your own posts and comments (5, 10, 50, 100, 1000). Stored locally in this browser —
						the history lasts as long as the notification list (last 100 entries).
					</p>
					{#each milestoneEntries as n (n.id)}
						<InboxMilestone
							notification={n}
							on:open={(event) => openMilestone(event.detail)}
							on:dismiss={(event) => removeNotification(event.detail)}
						/>
					{:else}
						<p class="upvotes-hint">No upvote milestones yet.</p>
					{/each}
				</Stack>
			{:else}
				<Stack dir="c" gap={2}>
					<ContentViewProvider store={cvStore}>
						<VirtualFeed
							feedSize={feedEntries.length}
							feedKeys={feedEntries.map((entry) => entry.key)}
							on:more={more}
							{endOfFeed}
							feedEndIcon="file-circle-xmark"
							feedEndMessage="No more messages!"
							loading={loadingContent}
							loadMoreFailed={loadingContentFailed}
						>
							<div slot="feed-end-banner">
								{#if data.query.type === 'Unread'}
									<button class="secondary" on:click={onGotoInbox}>
										<Icon icon="envelope-circle-check" /> View Inbox
									</button>
								{/if}
							</div>
							<svelte:fragment let:index>
								{@const entry = feedEntries[index]}
								{#key entry.key}
									{#if entry.kind === 'milestone'}
										<InboxMilestone
											notification={entry.milestone}
											on:open={(event) => openMilestone(event.detail)}
											on:dismiss={(event) => removeNotification(event.detail)}
										/>
									{:else}
										{@const content = entry.content}
										{#if content.type === 'mention' || content.type === 'reply'}
											<Comment contentView={content} postOP="" showPost postLocked={content.view.post.locked}>
												<InboxReadButton {content} slot="actions-start" />
											</Comment>
										{:else if content.type === 'message'}
											<PrivateMessage privateMessageView={content.view}>
												<svelte:fragment slot="actions-start" let:toMe>
													{#if toMe}
														<InboxReadButton {content} />
													{/if}
												</svelte:fragment>
											</PrivateMessage>
										{/if}
									{/if}
								{/key}
								{#if index + 1 < feedEntries.length}
									<hr class="w-100" />
								{/if}
							</svelte:fragment>
						</VirtualFeed>
					</ContentViewProvider>
				</Stack>
			{/if}
		</div>
	</Stack>
	{#if !upvotesMode}
		<FeedNav busy={$refreshState.busy} on:refresh={refreshInbox} />
	{/if}
</div>

<script lang="ts">
	import { Stack, Select, Icon, focus } from 'sheodox-ui';
	import { effectiveInboxListing, inboxListingsFor, InboxSortOptions, InboxTypes } from '$lib/feed-filters';
	import Comment from '$lib/comments/Comment.svelte';
	import PrivateMessage from '$lib/PrivateMessage.svelte';
	import BusyButton from '$lib/BusyButton.svelte';
	import FilterButton from '$lib/FilterButton.svelte';
	import FilterToolbar from '$lib/FilterToolbar.svelte';
	import { selectFilterAndNavigate } from '$lib/filter-navigation';
	import ContentViewProvider from '$lib/ContentViewProvider.svelte';
	import InboxMilestone from '$lib/InboxMilestone.svelte';
	import InboxReadButton from '$lib/InboxReadButton.svelte';
	import { mergeInboxFeed } from '$lib/inbox-feed';
	import type { PageData } from './$types';
	import { getAppContext } from '$lib/app-context';
	import { getSettingsContext } from '$lib/settings-context';
	import Title from '$lib/Title.svelte';
	import VirtualFeed from '$lib/VirtualFeed.svelte';
	import FeedNav from '$lib/FeedNav.svelte';
	import { feedLoader } from '$lib/post-loader';
	import type { CommentSortType } from 'lemmy-js-client';
	import { createStatefulAction, navigateOnChange, parseDate } from '$lib/utils';
	import { invalidateAll, goto } from '$app/navigation';
	import {
		notificationList,
		isMilestoneNotification,
		milestoneNotificationMatchesAccount,
		markNotificationRead,
		markAllNotificationsRead,
		notificationAccountScope,
		removeNotification,
		normalizeNotificationUrl,
		type AppNotification
	} from '$lib/notifications';
	import {
		createContentViewStore,
		mentionViewToContentView,
		messageViewToContentView,
		replyViewToContentView
	} from '$lib/content-views';
	import { profile } from '$lib/profiles/profiles';

	export let data;

	$: queryType = data.query.type;

	let formEl: HTMLFormElement;

	const { unreadCount, checkUnread } = getAppContext();
	const { upvoteMilestoneNotifications } = getSettingsContext();
	$: client = $profile.client;
	$: jwt = $profile.jwt;
	$: canAccessInbox = data.profileId === $profile.id;

	const cvStore = createContentViewStore();

	// Local milestone history is available only after the explicit opt-in.
	$: availableInboxListings = inboxListingsFor($upvoteMilestoneNotifications);
	$: listing = effectiveInboxListing(data.query.listing, $upvoteMilestoneNotifications);
	$: upvotesMode = listing === 'Upvotes';
	$: milestoneEntries = $upvoteMilestoneNotifications
		? $notificationList.filter(
				(n) =>
					isMilestoneNotification(n) && milestoneNotificationMatchesAccount(n, $profile.instance, $profile.username)
		  )
		: [];
	$: unreadMilestoneCount = milestoneEntries.filter((entry) => !entry.read).length;
	$: feedEntries = mergeInboxFeed(
		$cvStore,
		listing === 'All' ? milestoneEntries : [],
		data.query.sort,
		data.query.type === 'Unread'
	);

	function openMilestone(n: AppNotification) {
		markNotificationRead(n.id);
		if (n.url) {
			goto(normalizeNotificationUrl(n.url));
		}
	}

	let loadingContent = false,
		loadingContentFailed = false,
		endOfFeed = false,
		loader: ReturnType<typeof initFeed>;

	$: refreshState = createStatefulAction<void>(async () => {
		if (!canAccessInbox) {
			return;
		}
		checkUnread();
		loader = initFeed(data);
		cvStore.clear();
		await more();
	});

	async function refreshInbox() {
		if ($refreshState.busy) {
			return;
		}
		await $refreshState.submit();
	}

	$: markAllReadState = createStatefulAction(async () => {
		if (!canAccessInbox) {
			return;
		}
		const requestProfileId = $profile.id,
			requestDataProfileId = data.profileId,
			requestClient = client,
			requestJwt = jwt,
			requestScope = notificationAccountScope($profile.instance, $profile.username);
		if (requestJwt) {
			await requestClient.markAllAsRead();
		}
		if (requestProfileId !== $profile.id || requestDataProfileId !== data.profileId) {
			return;
		}
		markAllNotificationsRead(requestScope, $upvoteMilestoneNotifications);
		invalidateAll();
		checkUnread();
	});

	$: {
		checkUnread();
		if (canAccessInbox) {
			if (!upvotesMode) {
				loader = initFeed(data);
				// load the first page of data
				more();
			}
		} else {
			// Do not leave the previous account's inbox visible while the
			// invalidated route is loading the newly selected account.
			cvStore.clear();
			loadingContent = false;
			loadingContentFailed = false;
			endOfFeed = false;
		}
	}

	type InboxData = Awaited<ReturnType<typeof fetchInboxPage>>;

	function navigateFilters() {
		formEl.dispatchEvent(new Event('change', { bubbles: true }));
	}

	function selectType(type: string) {
		return selectFilterAndNavigate(queryType, type, (value) => (queryType = value), navigateFilters);
	}

	async function onGotoInbox() {
		await selectType('All');
	}

	function initFeed(data: PageData) {
		const requestClient = client,
			requestJwt = jwt,
			requestProfileId = data.profileId;
		const newLoader = feedLoader<InboxData>(
			async (page) => {
				return await fetchInboxPage(page, data, requestClient, requestJwt, requestProfileId);
			},
			(res) => (res ? res.replies.length + res.mentions.length + res.messages.length : 0)
		);

		loadingContent = false;
		loadingContentFailed = false;
		endOfFeed = false;
		cvStore.clear();

		return newLoader;
	}

	async function fetchInboxPage(
		page: number,
		pageData: PageData,
		requestClient: typeof client,
		requestJwt: typeof jwt,
		requestProfileId: string
	) {
		if (!requestJwt || requestProfileId !== $profile.id || data.profileId !== requestProfileId) {
			return;
		}

		const form = {
			sort: pageData.query.sort as CommentSortType,
			unread_only: pageData.query.type === 'Unread',
			page,
			limit: 20
		};

		const feedListing = effectiveInboxListing(pageData.query.listing, $upvoteMilestoneNotifications),
			isListing = (option: string) => feedListing === option || feedListing === 'All';

		const [replies, mentions, messages] = await Promise.all([
			isListing('Replies') ? requestClient.getReplies(form).then((c) => c.replies) : [],
			isListing('Mentions') ? requestClient.getPersonMentions(form).then((c) => c.mentions) : [],
			isListing('Messages') ? requestClient.getPrivateMessages(form).then((c) => c.private_messages) : []
		]);

		return {
			replies,
			mentions,
			messages,
			listing: feedListing,
			sort: pageData.query.sort
		};
	}

	async function more() {
		if (upvotesMode || !canAccessInbox || endOfFeed || loadingContent) {
			return;
		}
		loadingContent = true;

		const qs = location.search,
			requestLoader = loader,
			requestProfileId = $profile.id,
			requestDataProfileId = data.profileId;
		const feedData = (await requestLoader.next()).value;
		const current =
			qs === location.search &&
			requestLoader === loader &&
			requestProfileId === $profile.id &&
			requestDataProfileId === data.profileId &&
			canAccessInbox;
		// A stale loader must not clear a newer request's loading flag. If this
		// loader is still current, release the flag even when its result is stale.
		if (requestLoader === loader) {
			loadingContent = false;
		}
		if (current) {
			loadingContentFailed = feedData.error;
			endOfFeed = feedData.endOfFeed;
			if (!feedData.error && feedData.response) {
				cvStore.append(getContentViews(feedData.response));
			}
		}
	}

	function getContentViews(inboxData: InboxData) {
		if (!inboxData) {
			return [];
		}

		const replies = inboxData.replies.map(replyViewToContentView),
			mentions = inboxData.mentions.map(mentionViewToContentView),
			messages = inboxData.messages.map(messageViewToContentView);

		if (inboxData.listing === 'All') {
			return [...replies, ...mentions, ...messages].sort((a, b) => {
				const aPublished = parseDate(a.published).getTime(),
					bPublished = parseDate(b.published).getTime();

				if (inboxData.sort === 'New') {
					return bPublished - aPublished;
				} else if (inboxData.sort === 'Old') {
					return aPublished - bPublished;
				} else {
					return b.id - a.id;
				}
			});
		}

		switch (inboxData.listing) {
			case 'Replies':
				return replies;
			case 'Mentions':
				return mentions;
			case 'Messages':
				return messages;
		}

		return [];
	}
</script>
