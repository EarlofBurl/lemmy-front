<style>
	.reports-listing,
	.reports-types {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.25rem;
		min-width: 0;
	}
	.reports-listing {
		justify-content: flex-start;
	}
	.reports-types {
		justify-content: center;
	}
	.reports-refresh :global(.button) {
		margin: 0;
		white-space: nowrap;
	}
</style>

<FilterToolbar cl="py-4">
	<form method="GET" use:navigateOnChange bind:this={formEl} class="filter-form">
		<input type="hidden" name="state" value={selectedState} />
		<input type="hidden" name="type" value={selectedType} />
		<div class="filter-start reports-listing" role="group" aria-label="Listing">
			{#each ReportFeedStateOptions as opt}
				<FilterButton
					data-report-state={opt.value}
					selected={selectedState === opt.value}
					on:click={() => selectState(opt.value)}
				>
					{opt.label}
				</FilterButton>
			{/each}
		</div>
		<div class="filter-center reports-types" role="group" aria-label="Type">
			{#each ReportFeedTypeOptions as opt}
				<FilterButton
					data-report-type={opt.value}
					selected={selectedType === opt.value}
					on:click={() => selectType(opt.value)}
				>
					{opt.label}
				</FilterButton>
			{/each}
		</div>
		<div class="filter-end reports-refresh">
			<BusyButton type="button" on:click={$refreshState.submit} busy={$refreshState.busy} cl="tertiary"
				>Refresh</BusyButton
			>
		</div>
	</form>
</FilterToolbar>

{#if canAccessReports}
	<Stack dir="c" gap={2}>
		<ContentViewProvider store={cvStore}>
			<VirtualFeed
				feedSize={$cvStore.length}
				on:more={more}
				{endOfFeed}
				feedEndIcon="file-circle-xmark"
				feedEndMessage="No more reports!"
				loading={loadingContent}
				loadMoreFailed={loadingContentFailed}
			>
				<svelte:fragment let:index>
					{@const content = $cvStore[index]}
					{#if content.type === 'post-report'}
						<ReportedPost
							view={content.view}
							bannedFromCommunity={$bannedUsers.get(content.view.post_creator.id) ?? false}
						/>
					{:else if content.type === 'comment-report'}
						<ReportedComment
							view={content.view}
							bannedFromCommunity={$bannedUsers.get(content.view.comment_creator.id) ?? false}
						/>
					{/if}
					{#if index + 1 < $cvStore.length}
						<hr class="w-100 my-6" />
					{/if}
				</svelte:fragment>
			</VirtualFeed>
		</ContentViewProvider>
	</Stack>
{/if}

<script lang="ts">
	import { Stack } from 'sheodox-ui';
	import FilterButton from '$lib/FilterButton.svelte';
	import FilterToolbar from '$lib/FilterToolbar.svelte';
	import { selectFilterAndNavigate } from '$lib/filter-navigation';
	import { ReportFeedStateOptions, ReportFeedTypeOptions } from '$lib/feed-filters.js';
	import { getAppContext } from '$lib/app-context.js';
	import {
		commentReportViewToContentView,
		createContentViewStore,
		postReportViewToContentView
	} from '$lib/content-views.js';
	import ContentViewProvider from '$lib/ContentViewProvider.svelte';
	import VirtualFeed from '$lib/VirtualFeed.svelte';
	import BusyButton from '$lib/BusyButton.svelte';
	import { createStatefulAction, navigateOnChange, parseDate } from '$lib/utils.js';
	import type { PageData } from './$types';
	import { feedLoader } from '$lib/post-loader';
	import ReportedPost from './ReportedPost.svelte';
	import ReportedComment from './ReportedComment.svelte';
	import { writable } from 'svelte/store';
	import { setBannedUsers } from './banned-users-context';
	import { profile } from '$lib/profiles/profiles';
	import { siteUserCanModerate } from '$lib/moderation';

	export let data;

	$: selectedState = data.query.state;
	$: selectedType = data.query.type;
	let formEl: HTMLFormElement;

	const { checkUnreadReports, siteMeta } = getAppContext();
	$: client = $profile.client;
	$: jwt = $profile.jwt;
	$: canAccessReports = data.profileId === $profile.id && siteUserCanModerate($siteMeta);

	const cvStore = createContentViewStore();
	const bannedUsers = writable(new Map<number, boolean>());

	setBannedUsers(bannedUsers);

	let loadingContent = false,
		loadingContentFailed = false,
		endOfFeed = false,
		loader: ReturnType<typeof initFeed>;

	$: refreshState = createStatefulAction(async () => {
		if (!canAccessReports) {
			return;
		}
		checkUnreadReports();
		loader = initFeed(data);
		cvStore.clear();
		await more();
	});

	$: {
		if (canAccessReports) {
			checkUnreadReports();
			loader = initFeed(data);
			// load the first page of data
			more();
		} else {
			// Do not leave the previous account's report queue visible while the
			// invalidated route is loading or rejecting the new account.
			cvStore.clear();
			loadingContent = false;
			loadingContentFailed = false;
			endOfFeed = false;
		}
	}

	type RepordsData = Awaited<ReturnType<typeof fetchReportsPage>>;

	function navigateFilters() {
		formEl.dispatchEvent(new Event('change', { bubbles: true }));
	}

	function selectState(state: string) {
		return selectFilterAndNavigate(selectedState, state, (value) => (selectedState = value), navigateFilters);
	}

	function selectType(type: string) {
		return selectFilterAndNavigate(selectedType, type, (value) => (selectedType = value), navigateFilters);
	}

	function initFeed(data: PageData) {
		const newLoader = feedLoader<RepordsData>(
			async (page) => {
				return await fetchReportsPage(page, data);
			},
			(res) => (res ? res.posts.length + res.comments.length : 0)
		);

		loadingContent = false;
		loadingContentFailed = false;
		endOfFeed = false;
		cvStore.clear();

		return newLoader;
	}

	async function fetchReportsPage(page: number, data: PageData) {
		if (!jwt || !canAccessReports) {
			return;
		}

		const form = {
			unresolved_only: data.query.state === 'Unread',
			page,
			limit: 20
		};

		const isType = (type: string) => data.query.type === type || data.query.type === 'All';

		const [posts, comments] = await Promise.all([
			isType('Posts') ? client.listPostReports(form).then((c) => c.post_reports) : [],
			isType('Comments') ? client.listCommentReports(form).then((c) => c.comment_reports) : []
		]);

		[
			...posts.map((p) => ({ view: p, creatorId: p.post_creator.id })),
			...comments.map((c) => ({ view: c, creatorId: c.comment_creator.id }))
		].forEach(({ view, creatorId }) => {
			bannedUsers.update((b) => {
				b.set(creatorId, view.creator_banned_from_community);
				return b;
			});
		});

		return {
			posts,
			comments
		};
	}

	async function more() {
		if (!canAccessReports || endOfFeed || loadingContent) {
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
			canAccessReports;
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

	function getContentViews(reportsData: RepordsData) {
		if (!reportsData) {
			return [];
		}

		const posts = reportsData.posts.map(postReportViewToContentView),
			comments = reportsData.comments.map(commentReportViewToContentView);

		if (data.query.type === 'All') {
			return [...posts, ...comments].sort((a, b) => {
				const aPublished = parseDate(a.published).getTime(),
					bPublished = parseDate(b.published).getTime();

				// newest first
				return bPublished - aPublished;
			});
		}

		switch (data.query.type) {
			case 'Posts':
				return posts;
			case 'Comments':
				return comments;
		}

		return [];
	}
</script>
