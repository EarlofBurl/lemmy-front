<style lang="scss">
	.bio {
		background: var(--sx-gray-transparent);
		border-radius: 10px;
		overflow: hidden;
	}

	.user-address {
		align-self: start;
	}
	.sx-list-item .column {
		overflow: hidden;
	}
	.useless-vibe {
		opacity: 0.2;
	}
	.vibe-check-list {
		max-height: 20rem;
		overflow: auto;
	}
	.vibe-community-breakdown {
		grid-template-columns: 3fr 1fr;
	}
</style>

<Title title={data.personUsername} />

{#key data}
	<ContentViewProvider store={cvStore}>
		<PostsPage
			on:more={() => more(data.query.type)}
			on:refresh={() => refresh(data, false)}
			feedType="user"
			profileId={data.profileId}
			pageBaseUrl={data.pageBaseUrl}
			{resetScrollOnProfileChange}
			personView={data.personView}
			{endOfFeed}
			selectedType={data.query.type}
			selectedListing={data.query.listing}
			selectedSort={data.query.sort}
			{loadingContent}
			{loadingContentFailed}
		>
			<div slot="sidebar">
				<Stack dir="c" gap={4}>
					<h1 class="m-0">
						<NameAtInstance
							place={data.personView.person}
							displayName={data.personView.person.display_name}
							prefix="@"
						/>
					</h1>

					<div class="user-address">
						<CopyableText text={userAddress} />
					</div>

					{#if isMe && canSaveSettings}
						<a class="button secondary w-100 m-0 text-align-center mb-4" href="/{$profile.instance}/settings/lemmy">
							<Icon icon="edit" /> Edit Profile
						</a>
					{/if}
					<article class="f-column gap-4">
						{#if data.personView.person.bio}
							<Accordion bind:open={$userBioOpen}>
								<span slot="title"><Icon icon="circle-user" /> Bio</span>
								<div>
									<div class="bio p-2">
										<Markdown md={data.personView.person.bio} />
									</div>
								</div>
							</Accordion>
						{/if}

						<Accordion bind:open={$userStatsOpen}>
							<span slot="title"><Icon icon="chart-simple" /> Stats</span>
							<div class="f-column gap-4">
								<ul class="sx-list">
									<UserCounts personView={data.personView} />

									<li class="sx-list-item">
										<ModlogLink
											highlight={false}
											highlightColor={'gray'}
											warn={$showModlogWarning}
											label="Modlog (actions on this user)"
											targetId={data.personView.person.id}
										/>
									</li>
									<!-- probably unnecessary to check this, but just in case -->
									{#if data.personView.person.actor_id.startsWith('http')}
										<li class="sx-list-item">
											<ExternalLink href={data.personView.person.actor_id} cl="inline-link"
												><Icon icon="arrow-up-right-from-square" /> Original Profile</ExternalLink
											>
										</li>
									{/if}
								</ul>
							</div>
						</Accordion>
						{#if iAmAMod}
							<Accordion bind:open={$vibeCheckOpen}>
								<span slot="title"><Icon icon="shield-alt" /> Vibe Check </span>
								<div class="f-column gap-4">
									<p class="m-0">
										<Icon icon="info-circle" /> This is a running total of scores for posts and comments from this user in
										various communities to help you identify trolls. Only totals the scores of things loaded on this page
										so far.
									</p>
									<ul class="sx-list vibe-check-list">
										<li class="sx-list-item two-columns">
											<span class="column" class:useless-vibe={posts.length === 0}>
												Posts ({posts.length})
												<Vibe score={vibeScorePosts} />
											</span>
											<span class="column" class:useless-vibe={comments.length === 0}>
												Comments ({comments.length})
												<Vibe score={vibeScoreComments} />
											</span>
										</li>
										{#each vibeCommunitiesByScore as com}
											{@const communityName = nameAtInstance(com.community)}
											<li class="sx-list-item two-columns vibe-community-breakdown">
												<span class="column"
													><CommunityLink community={com.community} href="/{$profile.instance}/c/{communityName}" />
												</span>
												<span class="column"><Vibe score={com.score} /></span>
											</li>
										{/each}
									</ul>
								</div>
							</Accordion>
						{/if}
					</article>

					{#if data.moderates && data.moderates.length}
						<article>
							<Accordion bind:open={$userModeratesOpen}>
								<span slot="title"><Icon icon="user-shield" /> Moderates</span>
								<ul class="sx-list">
									{#each data.moderates as mod}
										<li class="sx-list-item">
											<CommunityLink community={mod.community} />
										</li>
									{/each}
								</ul>
							</Accordion>
						</article>
					{/if}
				</Stack>

				<hr class="my-8" />
			</div>
		</PostsPage>
	</ContentViewProvider>
{/key}

<script lang="ts">
	import { Accordion, Stack, ExternalLink, Icon } from 'sheodox-ui';
	import PostsPage from '$lib/feeds/posts/PostsPage.svelte';
	import UserCounts from '$lib/UserCounts.svelte';
	import Markdown from '$lib/Markdown.svelte';
	import NameAtInstance from '$lib/NameAtInstance.svelte';
	import CommunityLink from '$lib/CommunityLink.svelte';
	import ContentViewProvider from '$lib/ContentViewProvider.svelte';
	import { userFeedLoader } from '$lib/post-loader.js';
	import Title from '$lib/Title.svelte';
	import { loadFeedData } from '$lib/feed-query.js';
	import type { PageData } from './$types';
	import { createContentViewStore } from '$lib/content-views';
	import type { ContentView } from '$lib/content-views';
	import { feedCacheKey, getCachedFeed, isFeedRequestCurrent, setCachedFeed, cachedFeedStart } from '$lib/feed-cache';
	import { syncReadStatesForCachedFeed } from '$lib/feeds/posts/scroll-read';
	import { filterContentViews } from '$lib/feed-filter';
	import { get } from 'svelte/store';
	import { onDestroy } from 'svelte';
	import ModlogLink from '$lib/ModlogLink.svelte';
	import { getSettingsContext } from '$lib/settings-context';
	import { profile } from '$lib/profiles/profiles';
	import { getSoftwareProfile, normalizeHost, profileHasCapability, softwareProfiles } from '$lib/piefed/software';
	import { localStorageBackedStore } from '$lib/utils';
	import CopyableText from '$lib/CopyableText.svelte';
	import { nameAtInstance } from '$lib/nav-utils';
	import Vibe from '$lib/feeds/posts/Vibe.svelte';
	import { getAppContext } from '$lib/app-context';
	import { createProfileFeedGeneration } from '$lib/profiles/profile-feed-generation';
	import {
		aggregateVibeCommunities,
		filterProfileComments,
		filterProfilePosts,
		sumVibeScores
	} from '$lib/profiles/profile-vibe';
	import {
		endFreezeDiagnosticSession,
		getActiveFreezeDiagnosticSessionReason,
		measureDiagnostic,
		recordDiagnostic,
		startFreezeDiagnosticSession,
		type DiagnosticDetails
	} from '$lib/freeze-diagnostics';

	export let data;

	const { showModlogWarning, postFilterKeywords } = getSettingsContext();
	const { siteMeta } = getAppContext();
	const cvStore = createContentViewStore();
	let profileDiagnosticPersonId: number | undefined;
	let profileDiagnosticSession: string | undefined;

	function syncProfileDiagnosticSession(personId: number): void {
		if (personId === profileDiagnosticPersonId && getActiveFreezeDiagnosticSessionReason() !== 'profile-menu') {
			return;
		}
		if (profileDiagnosticSession) {
			endFreezeDiagnosticSession('profile-replaced', profileDiagnosticSession);
		}
		profileDiagnosticPersonId = personId;
		profileDiagnosticSession = startFreezeDiagnosticSession('profile-open');
	}

	syncProfileDiagnosticSession(data.personView.person.id);

	function recordProfileDiagnostic(type: string, details: DiagnosticDetails = {}): void {
		if (profileDiagnosticSession) {
			recordDiagnostic(type, details, profileDiagnosticSession);
		}
	}

	function measureProfileDiagnostic<T>(type: string, details: DiagnosticDetails, callback: () => T): T {
		if (profileDiagnosticSession) {
			return measureDiagnostic(type, details, callback, profileDiagnosticSession);
		}
		return callback();
	}

	const userBioOpen = localStorageBackedStore('user-page-sidebar-bio-open', true);
	const userStatsOpen = localStorageBackedStore('user-page-sidebar-stats-open', true);
	const userModeratesOpen = localStorageBackedStore('user-page-sidebar-moderates-open', true);
	const vibeCheckOpen = localStorageBackedStore('user-page-sidebar-vibe-check-open', true);

	const feedGeneration = createProfileFeedGeneration();
	let loader: ReturnType<typeof initFeed>,
		activeProfileId = data.profileId,
		activeCacheKey = feedCacheKey(data.profileId, data.pageBaseUrl),
		resetScrollOnProfileChange = false;
	$: {
		refresh(data);
	}

	$: isMe = data.personView.person.local && data.personView.person.name === $profile.username;
	$: softwareProfile = $softwareProfiles[normalizeHost($profile.instance)] ?? getSoftwareProfile($profile.instance);
	$: canSaveSettings = profileHasCapability(softwareProfile, 'saveUserSettings');
	$: userAddress = '@' + nameAtInstance(data.personView.person, '', { alwaysShowInstance: true });
	$: iAmAMod = ($siteMeta.my_user?.moderates?.length ?? 0) > 0;
	// the vibe check numbers are only shown to mods with the accordion open, so
	// only compute them then; opening the accordion re-runs these statements
	// immediately against the current $cvStore
	$: vibeCheckActive = iAmAMod && $vibeCheckOpen;
	$: posts = vibeCheckActive
		? measureProfileDiagnostic('profile-filter-posts', { items: $cvStore.length }, () => filterProfilePosts($cvStore))
		: [];
	$: comments = vibeCheckActive
		? measureProfileDiagnostic('profile-filter-comments', { items: $cvStore.length }, () =>
				filterProfileComments($cvStore)
		  )
		: [];

	$: vibeScorePosts = vibeCheckActive
		? measureProfileDiagnostic('profile-vibe-posts', { items: posts.length }, () => sumVibeScores(posts))
		: 0;

	$: vibeScoreComments = vibeCheckActive
		? measureProfileDiagnostic('profile-vibe-comments', { items: comments.length }, () => sumVibeScores(comments))
		: 0;

	$: vibeCommunitiesByScore = vibeCheckActive
		? measureProfileDiagnostic('profile-vibe-communities', { items: posts.length + comments.length }, () =>
				aggregateVibeCommunities(posts, comments)
		  )
		: [];

	function refresh(data: PageData, useCache = true) {
		// a refresh or data change replaces the loader, so any load still in
		// flight belongs to a stale generation and must not apply its result
		feedGeneration.bump();
		resetScrollOnProfileChange = data.profileId !== activeProfileId;
		activeProfileId = data.profileId;
		activeCacheKey = feedCacheKey(data.profileId, data.pageBaseUrl);
		syncProfileDiagnosticSession(data.personView.person.id);
		// the cache is only used when navigating to the feed, an explicit
		// refresh (button) always loads fresh data from the server
		const cached = useCache ? getCachedFeed(activeCacheKey) : undefined;
		if (cached) {
			// restore the previous feed state (timeline persistence) instead of
			// reloading from scratch, paging continues after the cached items
			cvStore.clear();
			cvStore.set(cached.items);
			endOfFeed = cached.endOfFeed;
			loadingContent = false;
			loadingContentFailed = false;
			const { startPage, loadedIds } = cachedFeedStart(cached.items);
			loader = initFeed(data, startPage, loadedIds);
			// refresh read flags in the background so posts marked read on
			// another device show as read in the restored feed
			syncReadStatesForCachedFeed(
				{
					type: data.query.type,
					listing: data.query.listing,
					sort: data.query.sort,
					username: data.personUsername
				},
				cached.items
			);
			return;
		}
		loader = initFeed(data);
		// load the first page of data
		cvStore.clear();
		endOfFeed = false;
		loadingContent = false;
		loadingContentFailed = false;
		more(data.query.type);
	}

	function initFeed(data: PageData, startPage = 1, loadedIds?: Set<string>) {
		return userFeedLoader({
			sort: data.query.sort,
			type: data.query.type,
			startPage,
			loadedIds,
			queryFn: async (page: number) => {
				return await loadFeedData({
					page,
					listing: data.query.listing,
					sort: data.query.sort,
					type: data.query.type,
					username: data.personUsername
				});
			}
		});
	}

	let loadingContent = false,
		loadingContentFailed = false,
		endOfFeed = false;

	function filterContentType(cv: ContentView[], type: string) {
		// overview shows both types
		if (type === 'Overview' || type === 'Saved') {
			return cv;
		} else if (type === 'Comments') {
			return cv.filter((content) => content.type === 'comment');
		} else {
			// post and saved only shows posts
			return cv.filter((content) => content.type === 'post');
		}
	}

	async function more(cvType: string) {
		if (endOfFeed || loadingContent || !loader) {
			recordProfileDiagnostic('profile-load-skip', { loadingContent, endOfFeed });
			return;
		}
		loadingContent = true;

		// Snapshot route, generation, profile and cache key before loading. A
		// response from the previous account must never enter the new feed.
		const routeCursor = feedGeneration.capture({ pathname: location.pathname, query: location.search });
		const cursor = {
				generation: routeCursor.generation,
				cacheKey: activeCacheKey,
				profileId: activeProfileId,
				query: routeCursor.query
			},
			requestLoader = loader;
		const started = Date.now();
		recordProfileDiagnostic('profile-load-start', { type: cvType });
		try {
			const more = (await requestLoader.next()).value;
			recordProfileDiagnostic('profile-load-end', {
				type: cvType,
				durationMs: Date.now() - started,
				queryChanged: cursor.query !== location.search,
				pathChanged: routeCursor.pathname !== location.pathname,
				received: more.contentViews.length,
				error: !!more.error,
				endOfFeed: more.endOfFeed
			});
			const currentRoute = { pathname: location.pathname, query: location.search };
			const current = {
				generation: feedGeneration.current(),
				cacheKey: activeCacheKey,
				profileId: activeProfileId,
				query: currentRoute.query
			};
			if (
				!feedGeneration.isCurrent(routeCursor, currentRoute) ||
				!isFeedRequestCurrent(cursor, current, get(profile).id)
			) {
				// refreshed, navigated, switched accounts or destroyed while loading:
				// discard the result instead of overwriting the current feed's state
				recordProfileDiagnostic('profile-load-stale', { type: cvType, generation: cursor.generation });
				return;
			}
			loadingContentFailed = more.error;
			cvStore.append(filterContentType(filterContentViews(more.contentViews, $postFilterKeywords), cvType));
			endOfFeed = more.endOfFeed;
			setCachedFeed(cursor.cacheKey, get(cvStore), endOfFeed);

			loadingContent = false;
		} catch (error) {
			recordProfileDiagnostic('profile-load-error', {
				type: cvType,
				durationMs: Date.now() - started
			});
			const currentRoute = { pathname: location.pathname, query: location.search };
			const current = {
				generation: feedGeneration.current(),
				cacheKey: activeCacheKey,
				profileId: activeProfileId,
				query: currentRoute.query
			};
			if (
				feedGeneration.isCurrent(routeCursor, currentRoute) &&
				isFeedRequestCurrent(cursor, current, get(profile).id)
			) {
				loadingContent = false;
				loadingContentFailed = true;
			}
			// the feed loader usually converts query failures into `error` results,
			// so a rejection here is unexpected and must not pass silently
			console.error('profile feed loader rejected', error);
		}
	}

	onDestroy(() => {
		// invalidate in-flight loads so they can't apply results after destroy
		feedGeneration.bump();
		recordProfileDiagnostic('profile-destroy', { items: get(cvStore).length, endOfFeed });
		setCachedFeed(activeCacheKey, get(cvStore), endOfFeed);
		if (profileDiagnosticSession) {
			endFreezeDiagnosticSession('profile-close', profileDiagnosticSession);
		}
	});
</script>
