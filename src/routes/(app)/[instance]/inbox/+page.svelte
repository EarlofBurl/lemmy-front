<style lang="scss">
	.inbox-page {
		position: relative;
		min-width: 0;
		min-height: 0;
		flex: 1;
		overflow: auto;
	}
	.inbox-toolbar {
		position: sticky;
		top: 0;
		z-index: 30;
		box-sizing: border-box;
		width: 100%;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: center;
		gap: 1rem;
		background: var(--sx-gray-875);
	}
	.inbox-filter-form {
		display: contents;
	}
	.inbox-listing {
		grid-column: 1;
		grid-row: 1;
		justify-self: start;
		min-width: 0;
	}
	.inbox-actions {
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
	.inbox-actions :global(.button) {
		margin: 0;
		white-space: nowrap;
	}
	.inbox-sort {
		grid-column: 3;
		grid-row: 1;
		justify-self: end;
		min-width: 0;
	}
	.inbox-content {
		min-width: 0;
	}
	@media (max-width: 700px) {
		.inbox-toolbar {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.inbox-listing {
			grid-column: 1;
			grid-row: 1;
		}
		.inbox-sort {
			grid-column: 2;
			grid-row: 1;
		}
		.inbox-actions {
			grid-column: 1 / -1;
			grid-row: 2;
			justify-self: center;
		}
	}
	.upvotes-hint {
		opacity: 0.7;
		font-size: 0.9rem;
		margin: 0.25rem 0;
	}
	.notification-item {
		align-items: flex-start;
		border-bottom: 1px solid var(--sx-gray-transparent-dark);
		cursor: pointer;
	}
	.notification-item.unread {
		background: var(--sx-orange-transparent, rgba(255, 140, 0, 0.12));
	}
	.notification-item-main {
		display: flex;
		gap: 0.5rem;
		flex: 1;
		min-width: 0;
		text-align: left;
		padding: 0.5rem 0.25rem 0.5rem 0.75rem;
	}
	.notification-item-text {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		flex: 1;
		min-width: 0;
	}
	.notification-thumb {
		width: 3rem;
		height: 3rem;
		object-fit: cover;
		border-radius: 0.3rem;
		flex-shrink: 0;
		align-self: center;
	}
	.notification-item-top {
		justify-content: space-between;
		gap: 0.5rem;
	}
	.notification-item time {
		font-size: 0.75rem;
		opacity: 0.7;
		white-space: nowrap;
	}
	.notification-community {
		font-size: 0.75rem;
		opacity: 0.7;
	}
	.notification-body {
		font-size: 0.85rem;
		opacity: 0.85;
		overflow: hidden;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
	}
	.notification-dismiss {
		align-self: flex-start;
		background: none;
		border: none;
		color: var(--sx-text-color);
		opacity: 0.5;
		cursor: pointer;
		padding: 0.5rem 0.6rem;
		flex-shrink: 0;
	}
	.notification-dismiss:hover {
		opacity: 1;
	}
</style>

<Title title="Inbox" />

<!-- Focus the main scroll area so keyboard scrolling works immediately. -->
<!-- svelte-ignore a11y-no-noninteractive-tabindex -->
<div class="inbox-page f-1 virtual-feed-scroll-container default-focus-area" tabindex={0} use:focus>
	<h1 class="inbox-title">Inbox</h1>
	<Stack dir="column" gap={1}>
		<div class="inbox-toolbar p-4">
			<form method="GET" use:navigateOnChange bind:this={formEl} class="inbox-filter-form">
				<div class="inbox-listing">
					<Select name="listing" value={data.query.listing} label="Listing">
						{#each InboxListings as opt}
							<option value={opt.value}>{opt.label}</option>
						{/each}
					</Select>
				</div>
				{#if !upvotesMode}
					<input type="hidden" name="type" value={queryType} />
					<div class="inbox-actions" role="group" aria-label="Message status">
						{#each InboxTypes as opt}
							<button
								type="button"
								class="button secondary"
								data-inbox-type={opt.value}
								aria-pressed={queryType === opt.value}
								on:click={() => selectType(opt.value)}
							>
								{opt.label}
							</button>
						{/each}
						{#if queryType === 'Unread'}
							<BusyButton
								type="button"
								cl="button secondary mark-all-read"
								busy={$markAllReadState.busy}
								on:click={$markAllReadState.submit}
								disabled={$unreadCount === 0}>Mark All As Read</BusyButton
							>
						{/if}
					</div>
					<div class="inbox-sort">
						<Select label="Sort" name="sort" required value={data.query.sort}>
							{#each InboxSortOptions as opt}
								<option value={opt.value}>{opt.label}</option>
							{/each}
						</Select>
					</div>
				{/if}
			</form>
		</div>
		<div class="inbox-content">
			{#if upvotesMode}
				<Stack dir="c" gap={2} cl="p-2">
					<p class="upvotes-hint">
						Upvote milestones of your own posts and comments (5, 10, 50, 100, 1000). Stored locally in this browser —
						the history lasts as long as the notification list (last 100 entries).
					</p>
					{#each milestoneEntries as n (n.id)}
						<div
							class="notification-item f-row align-items-start"
							class:unread={!n.read}
							role="button"
							tabindex="0"
							on:click={() => openMilestone(n)}
							on:keydown={(e) => {
								if (e.key === 'Enter' || e.key === ' ') {
									e.preventDefault();
									openMilestone(n);
								}
							}}
						>
							<div class="notification-item-main">
								{#if n.image}
									<img class="notification-thumb" src={n.image} alt="" loading="lazy" />
								{/if}
								<div class="notification-item-text">
									<span class="f-row align-items-center notification-item-top">
										<strong>{n.title}</strong>
										<time>{toRelativeTime(new Date(n.ts).toISOString())}</time>
									</span>
									{#if n.community}
										<span class="notification-community">in {n.community}</span>
									{/if}
									{#if n.body}
										<span class="notification-body">{n.body}</span>
									{/if}
								</div>
							</div>
							<button
								class="notification-dismiss"
								title="Dismiss"
								aria-label="Dismiss notification"
								on:click|stopPropagation={() => removeNotification(n.id)}
							>
								<Icon icon="xmark" />
							</button>
						</div>
					{:else}
						<p class="upvotes-hint">No upvote milestones yet.</p>
					{/each}
				</Stack>
			{:else}
				<Stack dir="c" gap={2}>
					<ContentViewProvider store={cvStore}>
						<VirtualFeed
							feedSize={$cvStore.length}
							on:more={more}
							{endOfFeed}
							feedEndIcon="file-circle-xmark"
							feedEndMessage="No more messages!"
							loading={loadingContent}
							loadMoreFailed={loadingContentFailed}
						>
							<div slot="feed-end-banner">
								{#if data.query.type === 'Unread'}
									<button class="secondary" on:click={onGotoRead}>
										<Icon icon="envelope-circle-check" /> View Read
									</button>
								{/if}
							</div>
							<svelte:fragment let:index>
								{@const content = $cvStore[index]}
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
								{#if index + 1 < $cvStore.length}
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
	import { InboxListings, InboxSortOptions, InboxTypes } from '$lib/feed-filters';
	import Comment from '$lib/comments/Comment.svelte';
	import PrivateMessage from '$lib/PrivateMessage.svelte';
	import BusyButton from '$lib/BusyButton.svelte';
	import ContentViewProvider from '$lib/ContentViewProvider.svelte';
	import InboxReadButton from '$lib/InboxReadButton.svelte';
	import type { PageData } from './$types';
	import { getAppContext } from '$lib/app-context';
	import Title from '$lib/Title.svelte';
	import VirtualFeed from '$lib/VirtualFeed.svelte';
	import FeedNav from '$lib/FeedNav.svelte';
	import { feedLoader } from '$lib/post-loader';
	import type { CommentSortType } from 'lemmy-js-client';
	import { createStatefulAction, navigateOnChange, parseDate, toRelativeTime } from '$lib/utils';
	import { invalidateAll, goto } from '$app/navigation';
	import {
		notificationList,
		isMilestoneNotification,
		milestoneNotificationMatchesAccount,
		markNotificationRead,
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
	import { tick } from 'svelte';

	export let data;

	$: queryType = data.query.type;

	let formEl: HTMLFormElement;

	const { unreadCount, checkUnread } = getAppContext();
	$: client = $profile.client;
	$: jwt = $profile.jwt;

	const cvStore = createContentViewStore();

	// "Upvotes" listing: milestone history from the local notification list
	// instead of the Lemmy inbox API
	$: upvotesMode = data.query.listing === 'Upvotes';
	$: milestoneEntries = $notificationList.filter(
		(n) => isMilestoneNotification(n) && milestoneNotificationMatchesAccount(n, $profile.instance, $profile.username)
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
		if (!jwt) {
			return;
		}

		await client.markAllAsRead();
		invalidateAll();
		checkUnread();
	});

	$: {
		checkUnread();
		if (!upvotesMode) {
			loader = initFeed(data);
			// load the first page of data
			more();
		}
	}

	type InboxData = Awaited<ReturnType<typeof fetchInboxPage>>;

	async function selectType(type: string) {
		if (type === queryType) {
			return;
		}
		queryType = type;
		await tick();
		formEl.dispatchEvent(new Event('change', { bubbles: true }));
	}

	async function onGotoRead() {
		await selectType('All');
	}

	function initFeed(data: PageData) {
		const newLoader = feedLoader<InboxData>(
			async (page) => {
				return await fetchInboxPage(page, data);
			},
			(res) => (res ? res.replies.length + res.mentions.length + res.messages.length : 0)
		);

		loadingContent = false;
		loadingContentFailed = false;
		endOfFeed = false;
		cvStore.clear();

		return newLoader;
	}

	async function fetchInboxPage(page: number, data: PageData) {
		if (!jwt) {
			return;
		}

		const form = {
			sort: data.query.sort as CommentSortType,
			unread_only: data.query.type === 'Unread',
			page,
			limit: 20
		};

		const isListing = (listing: string) => data.query.listing === listing || data.query.listing === 'All';

		const [replies, mentions, messages] = await Promise.all([
			isListing('Replies') ? client.getReplies(form).then((c) => c.replies) : [],
			isListing('Mentions') ? client.getPersonMentions(form).then((c) => c.mentions) : [],
			isListing('Messages') ? client.getPrivateMessages(form).then((c) => c.private_messages) : []
		]);

		return {
			replies,
			mentions,
			messages
		};
	}

	async function more() {
		if (upvotesMode || endOfFeed || loadingContent) {
			return;
		}
		loadingContent = true;

		const qs = location.search;
		const feedData = (await loader.next()).value;
		if (qs === location.search) {
			loadingContentFailed = feedData.error;
			endOfFeed = feedData.endOfFeed;
			if (!feedData.error && feedData.response) {
				cvStore.append(getContentViews(feedData.response));
			}

			loadingContent = false;
		}
	}

	function getContentViews(inboxData: InboxData) {
		if (!inboxData) {
			return [];
		}

		const replies = inboxData.replies.map(replyViewToContentView),
			mentions = inboxData.mentions.map(mentionViewToContentView),
			messages = inboxData.messages.map(messageViewToContentView);

		if (data.query.listing === 'All') {
			return [...replies, ...mentions, ...messages].sort((a, b) => {
				const aPublished = parseDate(a.published).getTime(),
					bPublished = parseDate(b.published).getTime();

				if (data.query.sort === 'New') {
					return bPublished - aPublished;
				} else if (data.query.sort === 'Old') {
					return aPublished - bPublished;
				} else {
					return b.id - a.id;
				}
			});
		}

		switch (data.query.listing) {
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
