<style lang="scss">
	main {
		max-width: 100vw;
	}
	.loading-overlay {
		position: fixed;
		z-index: 1000000;
		inset: 0;
		background: var(--sx-gray-transparent-dark);
	}
	.root-layout-content {
		margin-top: var(--app-header-height);
	}
	.header-center {
		display: flex;
		align-items: center;
		gap: var(--sx-spacing-2);
		width: 100%;
	}
	.header-search-form {
		display: flex;
		align-items: center;
		gap: var(--sx-spacing-1);

		:global(.input-group) {
			flex: 1;
		}
	}
	.header-search-type {
		background: var(--sx-input-bg);
		color: var(--sx-text-color);
		border: none;
		border-radius: 0.2rem;
		padding: 0.55rem 0.6rem 0.55rem 0.5rem;
		font-size: 0.9rem;
		font-weight: 600;
		cursor: pointer;
		outline: none;
	}
	.notification-menu {
		display: flex;
		flex-direction: column;
		width: min(34rem, calc(100vw - 2rem));
		min-width: 0;
		max-width: calc(100vw - 2rem);
		max-height: 70vh;
		overflow-y: auto;
	}
	.notification-menu-head {
		justify-content: space-between;
		gap: 1rem;
		padding: 0.75rem 1rem;
		border-bottom: 1px solid var(--sx-gray-transparent-dark);
	}
	.notification-menu-head strong {
		white-space: nowrap;
	}
	.notification-menu .notification-menu-head .button {
		width: auto;
		flex-shrink: 0;
		padding: 0.35rem 0.5rem;
	}
	.notification-item {
		position: relative;
		align-items: flex-start;
		border-bottom: 1px solid var(--sx-gray-transparent-dark);
	}
	.notification-item.unread {
		background: var(--sx-orange-transparent, rgba(255, 140, 0, 0.12));
	}
	.notification-item-main {
		display: flex;
		cursor: pointer;
		box-sizing: border-box;
		gap: 0.75rem;
		flex: 1;
		min-width: 0;
		width: 100%;
		text-align: left;
		padding: 0.75rem 3.25rem 0.75rem 0.875rem;
	}
	.notification-item-text {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		flex: 1;
		min-width: 0;
	}
	.notification-title {
		display: block;
		line-height: 1.35;
		overflow-wrap: anywhere;
	}
	.notification-thumb {
		width: 3rem;
		height: 3rem;
		object-fit: cover;
		border-radius: 0.3rem;
		flex-shrink: 0;
		align-self: flex-start;
	}
	.notification-item-meta {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
	}
	.notification-community {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.75rem;
		opacity: 0.7;
	}
	.notification-item:hover {
		background: var(--sx-gray-transparent-dark);
	}
	.notification-item.unread:hover {
		background: var(--sx-orange-transparent, rgba(255, 140, 0, 0.12));
	}
	.notification-item .notification-dismiss {
		position: absolute;
		top: 0.45rem;
		right: 0.45rem;
		z-index: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 1.75rem;
		height: 1.75rem;
		padding: 0;
		border: none;
		border-radius: 0.25rem;
		background: transparent;
		color: var(--sx-text-color);
		opacity: 0.65;
		cursor: pointer;
		flex-shrink: 0;
	}
	.notification-item .notification-dismiss:hover {
		opacity: 1;
		background: var(--sx-gray-transparent-dark);
	}
	.notification-item time {
		margin-left: auto;
		flex-shrink: 0;
		font-size: 0.75rem;
		opacity: 0.7;
		white-space: nowrap;
	}
	.notification-body {
		margin-top: 0.15rem;
		font-size: 0.85rem;
		line-height: 1.4;
		opacity: 0.85;
		overflow: hidden;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow-wrap: anywhere;
	}
	.notification-empty {
		padding: 0.75rem;
		opacity: 0.7;
		margin: 0;
	}
	.detection-banner {
		position: fixed;
		top: var(--app-header-height);
		left: 0;
		right: 0;
		z-index: 999;
		padding: 0.4rem 1rem;
		font-size: 0.85rem;
		background: var(--sx-orange-transparent, rgba(255, 140, 0, 0.15));
		border-bottom: 1px solid var(--sx-gray-transparent-dark);
		text-align: center;
	}
	.notification-inbox-link {
		justify-content: center;
		border-top: 1px solid var(--sx-gray-transparent-dark);
		border-radius: 0;
	}
</style>

<Header
	appName={config.siteName || $siteMeta.site_view.site.name}
	href="/{$instance}"
	on:titleclick={onHeaderTitleClick}
	showMenuTrigger={true}
	bind:menuOpen={$navSidebarOpen}
	position="fixed"
>
	<div slot="logo" class="header-logo">
		<Logo />
	</div>
	<div slot="headerCenter" class="header-center">
		<form method="GET" action="/{$instance}/search" on:submit={onSearchSubmit} class="header-search-form">
			<select
				name="type"
				class="header-search-type"
				aria-label="Search type"
				title="What to search for"
				bind:value={$headerSearchType}
			>
				{#each searchTypeOptionsFor(isPiefed) as opt}
					<option value={opt.value}>{opt.label}</option>
				{/each}
			</select>
			<Search name="q" placeholder="Search" bind:value={headerSearchText} />
		</form>
		{#if $profile.loggedIn}
			<HeaderCreateMenu />
		{/if}
	</div>
	<div slot="headerEnd" class="f-row align-items-center">
		{#if data.loggedIn}
			<NavDropdown showOpenIcon={false}>
				<span
					slot="button"
					class="f-row align-items-center {visibleUnreadNotificationCount > 0 ? 'sx-badge-orange' : ''} p-2"
					title="Notifications"
					aria-label="Notifications"
				>
					<Icon icon="bell" />
					{#if visibleUnreadNotificationCount > 0}
						{visibleUnreadNotificationCount}
					{/if}
				</span>
				<div slot="menu" class="notification-menu">
					<div class="f-row align-items-center notification-menu-head">
						<strong>Notifications</strong>
						<button
							class="button"
							disabled={visibleUnreadNotificationCount === 0}
							on:click={() => markAllNotificationsRead(currentNotificationScope, $upvoteMilestoneNotifications)}
						>
							Mark all read
						</button>
					</div>
					{#each visibleNotifications as n (n.id)}
						<div class="notification-item f-row align-items-start" class:unread={!n.read}>
							<div
								class="notification-item-main"
								role="button"
								tabindex="0"
								on:click={() => openNotification(n)}
								on:keydown={(e) => {
									if (e.key === 'Enter' || e.key === ' ') {
										e.preventDefault();
										openNotification(n);
									}
								}}
							>
								{#if n.image}
									<img class="notification-thumb" src={n.image} alt="" loading="lazy" />
								{/if}
								<div class="notification-item-text">
									<strong class="notification-title">{n.title}</strong>
									<span class="notification-item-meta">
										{#if n.community}
											<span class="notification-community">in {n.community}</span>
										{/if}
										<time>{toRelativeTime(new Date(n.ts).toISOString())}</time>
									</span>
									{#if n.body}
										<span class="notification-body" title={n.body}>{n.body}</span>
									{/if}
								</div>
							</div>
							<button
								type="button"
								class="notification-dismiss"
								title="Dismiss"
								aria-label="Dismiss notification"
								on:click|stopPropagation={() => removeNotification(n.id)}
							>
								<Icon icon="xmark" />
							</button>
						</div>
					{:else}
						<p class="notification-empty">No notifications yet</p>
					{/each}
					<a class="button notification-inbox-link" href="/{$profile.instance}/inbox">
						<Icon icon="inbox" /> Open inbox
					</a>
				</div>
			</NavDropdown>
		{/if}
		{#if isModerator}
			<IconLink
				text="Unread Reports"
				icon="shield-halved"
				cl="{$unreadReportCount > 0 ? 'sx-badge-red' : ''} p-2"
				href="/{$profile.instance}/reports"
			>
				{$unreadReportCount}
			</IconLink>
		{/if}

		<span class="sx-badge-gray">
			{#if !$profile.loggedIn}
				<Icon icon="user-secret" />
			{/if}
			{instanceText}
		</span>

		<HeaderUserMenu on:accounts={() => (showAccountsSelector = true)} />
		<IconButton
			icon={$sidebarVisible ? 'angles-right' : 'angles-left'}
			on:click={() => ($sidebarVisible = !$sidebarVisible)}
			text="Toggle sidebar"
		/>
		<LogButton on:click={() => console.log(data)} text="Log Layout Data" small={false} />
		<WindowControls />
	</div>
</Header>

{#if softwareProfile.warning}
	<div class="detection-banner" role="status">
		<strong>Detection warning:</strong>
		{softwareProfile.warning}
	</div>
{/if}

<div class="f-row f-1 root-layout-content" class:pure-theme={$pureTheme}>
	<Toasts />
	<Modals />
	<Sidebar bind:menuOpen={$navSidebarOpen} docked={$navSidebarDocked}>
		<div slot="header" class="f-row align-items-center">
			<Logo />
			<h1 class="ml-2 sx-font-size-4">{config.siteName || $siteMeta.site_view.site.name}</h1>
		</div>

		<AppSidebar subscriptions={$siteMeta.my_user?.follows ?? []} />
	</Sidebar>

	<main class="f-column f-1">
		<CommunityContext>
			<ModContext>
				<slot />
			</ModContext>
		</CommunityContext>
	</main>

	{#if showAccountsSelector}
		<ProfileOverlay bind:visible={showAccountsSelector} />
	{/if}
	<UpdateCheck />
</div>

{#if showLoadingOverlay}
	<div class="loading-overlay sx-font-size-10 f-row align-items-center justify-content-center">
		<Spinner />
	</div>
{/if}

<script lang="ts">
	import { afterNavigate, beforeNavigate, goto, invalidateAll } from '$app/navigation';
	import CommunityContext from '$lib/community-context/CommunityContext.svelte';
	import ModContext from '$lib/mod/ModContext.svelte';
	import HeaderCreateMenu from './HeaderCreateMenu.svelte';
	import { Sidebar, Header, Icon, Search, Toasts, Modals, NavDropdown } from 'sheodox-ui';
	import ProfileOverlay from '$lib/profiles/ProfileOverlay.svelte';
	import { onDestroy, onMount } from 'svelte';
	import AppSidebar from './AppSidebar.svelte';
	import { getCtrlBasedHotkeys, setAppContext } from '$lib/app-context';
	import { config } from '$lib/config';
	import LogButton from '$lib/LogButton.svelte';
	import Spinner from '$lib/Spinner.svelte';
	import IconLink from '$lib/IconLink.svelte';
	import Logo from '$lib/Logo.svelte';
	import { writable, readable, derived } from 'svelte/store';
	import IconButton from '$lib/IconButton.svelte';
	import { setSettingsContext } from '$lib/settings-context';
	import HeaderUserMenu from './HeaderUserMenu.svelte';
	import WindowControls from '$lib/WindowControls.svelte';
	import { localStorageBackedStore, toRelativeTime } from '$lib/utils';
	import { searchTypeOptionsFor } from '$lib/feed-filters';
	import UpdateCheck from '$lib/UpdateCheck.svelte';
	import {
		clearPendingNotificationUrls,
		NOTIFICATION_OPEN_EVENT,
		openNotificationUrl,
		notificationActionUrl,
		notificationList,
		notificationAccountScope,
		notificationMatchesBell,
		addInboxNotifications,
		markInboxItemRead,
		markNotificationRead,
		markAllNotificationsRead,
		markInboxNotificationsRead,
		removeNotification,
		normalizeNotificationUrl,
		getInboxBaselineResult,
		updateInboxBaseline,
		type AppNotification
	} from '$lib/notifications';
	import { checkScoreMilestones, syncUpvoteMilestoneOptIn } from '$lib/milestones';
	import { resyncReadStates } from '$lib/feeds/posts/scroll-read';
	import { clearFeedCache } from '$lib/feed-cache';
	import { getSoftwareProfile, normalizeHost, profileHasCapability, softwareProfiles } from '$lib/piefed/software';
	import { AlexandriteSettingsDefaults } from '$lib/settings-context';
	import {
		colorScheme,
		cssVariables,
		downvoteHue,
		linkHue,
		pureTheme,
		themeHue,
		themeSaturation,
		upvoteHue
	} from '$lib/theme-stores';
	import { profile, instance } from '$lib/profiles/profiles';
	import { installFreezeDiagnostics, recordDiagnostic } from '$lib/freeze-diagnostics';
	import { isTauri } from '$lib/tauri';
	import { createHotkeyMapStore } from '$lib/hotkey-store';
	import { PollController } from '$lib/poll-controller';
	import { InboxNotificationCoordinator } from '$lib/inbox-notification-coordinator';
	import { siteUserCanModerate } from '$lib/moderation';

	export let data;

	const siteMeta = writable(data.site);
	$: siteMatchesProfile = data.profileId === $profile.id;
	$: $siteMeta = siteMatchesProfile ? data.site : { ...data.site, my_user: undefined };

	// there's an overlay that shows when navigating, but if the navigation is fast we don't want to show it,
	// so we delay it a little bit to cut down on annoying one or two frame flashes of the overlay
	const LOADING_OVERLAY_DELAY = 50;

	$: client = $profile.client;
	$: jwt = $profile.jwt;
	$: softwareProfile = $softwareProfiles[normalizeHost($profile.instance)] ?? getSoftwareProfile($profile.instance);
	$: isPiefed = softwareProfile.software === 'piefed';
	$: canModerate =
		profileHasCapability(softwareProfile, 'getModlog') && profileHasCapability(softwareProfile, 'getReportCount');
	$: currentNotificationScope = notificationAccountScope($profile.instance, $profile.username);
	// Persisted milestone history is hidden while the explicit opt-in is off.
	$: visibleNotifications = $notificationList.filter((n) =>
		notificationMatchesBell(n, $profile.instance, $profile.username, $upvoteMilestoneNotifications)
	);
	$: visibleUnreadNotificationCount = visibleNotifications.reduce((count, n) => count + (n.read ? 0 : 1), 0);

	const unreadCount = writable(0),
		unreadReportCount = writable(0);

	let showLoadingOverlay = false,
		showOverlayTimeout: ReturnType<typeof setTimeout>,
		showAccountsSelector = false,
		headerSearchText = '';

	// the search type picked in the header search bar, persisted so the
	// header keeps showing the type you usually search for
	const headerSearchType = localStorageBackedStore('header-search-type', 'All');

	// PieFed has no "All" search type — don't keep a stale value around.
	$: if (isPiefed && $headerSearchType === 'All') {
		$headerSearchType = 'Posts';
	}

	let reportSiteProfileId: string | undefined = data.profileId;
	$: isModerator = canModerate && siteMatchesProfile && siteUserCanModerate($siteMeta);
	$: if (!siteMatchesProfile) {
		$unreadReportCount = 0;
		reportSiteProfileId = undefined;
	} else if (reportSiteProfileId !== data.profileId) {
		// The identity poll fires before the invalidated site data commits. Fetch
		// once more when a newly committed site belongs to a moderator account.
		reportSiteProfileId = data.profileId;
		if (isModerator) {
			void checkUnreadReports();
		}
	}

	beforeNavigate((navigation) => {
		clearTimeout(showOverlayTimeout);
		if (!navigation.willUnload && navigation.type !== 'popstate') {
			showOverlayTimeout = setTimeout(() => (showLoadingOverlay = true), LOADING_OVERLAY_DELAY);
		}
	});

	// refresh the unread count (and with it the "(n)" tab title) when the user
	// navigates or comes back to the tab — the 15min poll alone leaves the
	// title stale after reading notifications. Debounced so rapid navigation
	// doesn't hammer the instance.
	let lastUnreadRefresh = 0,
		unreadRequestSequence = 0,
		reportRequestSequence = 0;
	function scheduleUnreadRefresh() {
		const now = Date.now();
		if (now - lastUnreadRefresh < 30_000) {
			return;
		}
		lastUnreadRefresh = now;
		void checkUnread();
	}

	afterNavigate(() => {
		clearTimeout(showOverlayTimeout);
		showLoadingOverlay = false;
		if (!$navSidebarDocked) {
			$navSidebarOpen = false;
		}
		scheduleUnreadRefresh();
	});

	const sidebarVisible = localStorageBackedStore('sidebar-visible', AlexandriteSettingsDefaults.sidebarVisible),
		showRelativeDates = localStorageBackedStore('show-relative-dates', AlexandriteSettingsDefaults.showRelativeDates),
		feedLayout = localStorageBackedStore('feed-layout', AlexandriteSettingsDefaults.feedLayout),
		nsfwImageHandling = localStorageBackedStore('nsfw-handling', AlexandriteSettingsDefaults.nsfwImageHandling),
		nsfwQuickBlur = localStorageBackedStore('nsfw-quick-blur', AlexandriteSettingsDefaults.nsfwQuickBlur),
		loadImagesAsWebp = localStorageBackedStore('load-images-as-webp', AlexandriteSettingsDefaults.loadImagesAsWebp),
		postPreviewLayout = localStorageBackedStore('post-preview-layout', AlexandriteSettingsDefaults.postPreviewLayout),
		postListLayoutContentPreview = localStorageBackedStore(
			'post-list-layout-content-preview',
			AlexandriteSettingsDefaults.postListLayoutContentPreview
		),
		postCardLayoutLeftAlignedButtons = localStorageBackedStore(
			'post-card-layout-left-aligned-buttons',
			AlexandriteSettingsDefaults.postCardLayoutLeftAlignedButtons
		),
		postCardLayoutFrostedGlassBackground = localStorageBackedStore(
			'post-card-layout-frosted-glass-background',
			AlexandriteSettingsDefaults.postCardLayoutFrostedGlassBackground
		),
		commentDefaultSort = localStorageBackedStore(
			'comment-default-sort',
			AlexandriteSettingsDefaults.commentDefaultSort
		),
		navSidebarOpen = writable(false),
		navSidebarDocked = localStorageBackedStore('nav-sidebar-docked', AlexandriteSettingsDefaults.navSidebarDocked),
		showModlogWarning = localStorageBackedStore('show-modlog', AlexandriteSettingsDefaults.showModlogWarning),
		showModlogWarningModerated = localStorageBackedStore(
			'show-modlog-moderated',
			AlexandriteSettingsDefaults.showModlogWarningModerated
		),
		postFilterKeywords = localStorageBackedStore(
			'post-filter-keywords',
			AlexandriteSettingsDefaults.postFilterKeywords
		),
		markReadOnScroll = localStorageBackedStore('mark-read-on-scroll', AlexandriteSettingsDefaults.markReadOnScroll),
		markReadOnOpen = localStorageBackedStore('mark-read-on-open', AlexandriteSettingsDefaults.markReadOnOpen),
		cardWidth = localStorageBackedStore('card-width', AlexandriteSettingsDefaults.cardWidth),
		fontScale = localStorageBackedStore('font-scale', AlexandriteSettingsDefaults.fontScale),
		notificationsEnabled = localStorageBackedStore(
			'notifications-enabled',
			AlexandriteSettingsDefaults.notificationsEnabled
		),
		upvoteMilestoneNotifications = localStorageBackedStore(
			'upvote-milestone-notifications',
			AlexandriteSettingsDefaults.upvoteMilestoneNotifications
		),
		navigationHotkeys = createHotkeyMapStore();

	// The basis setting already blurs; do not leave a stale temporary override behind.
	$: if ($nsfwImageHandling === 'BLUR' && $nsfwQuickBlur) {
		$nsfwQuickBlur = false;
	}

	$: syncUpvoteMilestoneOptIn($upvoteMilestoneNotifications);
	let milestonesInitialized = false;
	$: if (milestonesInitialized && jwt && $upvoteMilestoneNotifications && $profile.username) {
		void checkMilestones();
	}

	function isCurrentProfile(activeClient: typeof client, instance: string, username: string | undefined): boolean {
		return client === activeClient && $profile.instance === instance && $profile.username === username && !!jwt;
	}

	async function checkUnread() {
		if (!jwt) {
			return;
		}
		const activeClient = client,
			instance = $profile.instance,
			username = $profile.username,
			scope = notificationAccountScope(instance, username),
			osNotificationsEnabled = $notificationsEnabled,
			request = ++unreadRequestSequence,
			isCurrent = () => request === unreadRequestSequence && isCurrentProfile(activeClient, instance, username);

		try {
			const unread = await activeClient.getUnreadCount();
			if (!isCurrent()) {
				return;
			}

			const total = unread.replies + unread.mentions + unread.private_messages;
			$unreadCount = total;

			const detailsResult = getInboxBaselineResult(instance, username, total, 'details'),
				actions: Promise<void>[] = [],
				needsInboxDetails = $notificationList.some((n) => n.scope === scope && n.key?.startsWith('inbox:') && !n.body);
			if (total > 0 && (detailsResult === 'grew' || detailsResult === 'seeded' || needsInboxDetails)) {
				// New items are added on growth/seed. Existing entries with missing
				// snippets are refreshed in place without changing their read state
				// or firing another OS notification.
				if (detailsResult === 'grew' || detailsResult === 'seeded') {
					markInboxNotificationsRead(scope);
				}
				actions.push(
					addInboxNotifications(activeClient, instance, username, isCurrent).then(() => {
						if (isCurrent()) {
							updateInboxBaseline(instance, username, total, 'details');
						}
					})
				);
			} else if (detailsResult !== 'same') {
				updateInboxBaseline(instance, username, total, 'details');
			}
			if (detailsResult === 'dropped') {
				// the user read their inbox since the last poll
				markInboxNotificationsRead(scope);
			}

			// The coordinator serializes baseline reads, bounded notification sends and
			// commits per account; other accounts remain independent.
			actions.push(
				inboxNotificationCoordinator.run({
					client: activeClient,
					instance,
					username,
					counts: {
						replies: unread.replies,
						mentions: unread.mentions,
						pms: unread.private_messages
					},
					total,
					osNotificationsEnabled,
					isCurrent,
					notificationsEnabled: () => $notificationsEnabled
				})
			);
			await Promise.allSettled(actions);
		} catch {
			// Unsupported/rate-limited/offline — the next poll may retry.
		}
	}

	function openNotification(n: AppNotification) {
		if (n.scope && n.scope !== currentNotificationScope) {
			return;
		}
		const activeClient = client;
		markNotificationRead(n.id);
		if (n.url) {
			goto(normalizeNotificationUrl(n.url));
		}
		// opening an inbox notification also marks the reply/mention/PM as
		// read on the server, so the unread count (and "(n)" tab title) drops
		if (n.kind === 'inbox') {
			void markInboxItemRead(activeClient, n.key).then(() => {
				lastUnreadRefresh = 0;
				scheduleUnreadRefresh();
			});
		}
	}

	async function checkUnreadReports() {
		if (!jwt || !isModerator || !canModerate || !siteMatchesProfile) {
			return;
		}
		const activeClient = client,
			instance = $profile.instance,
			username = $profile.username,
			requestSiteProfileId = data.profileId,
			request = ++reportRequestSequence;

		try {
			const unread = await activeClient.getReportCount({});
			if (
				request !== reportRequestSequence ||
				!isCurrentProfile(activeClient, instance, username) ||
				!isModerator ||
				!canModerate ||
				!siteMatchesProfile ||
				data.profileId !== requestSiteProfileId
			) {
				return;
			}
			$unreadReportCount = unread.post_reports + unread.comment_reports;
		} catch {
			// Unsupported/rate-limited/offline — the next poll may retry.
		}
	}

	async function checkMilestones() {
		const username = $profile.username;
		if (!jwt || !$upvoteMilestoneNotifications || !username) {
			return;
		}
		const instance = $profile.instance,
			activeClient = client,
			osNotificationsEnabled = $notificationsEnabled;

		try {
			await checkScoreMilestones(activeClient, instance, username, osNotificationsEnabled, () => {
				return (
					$upvoteMilestoneNotifications &&
					!!jwt &&
					$profile.instance === instance &&
					$profile.username === username &&
					client === activeClient
				);
			});
		} catch {
			// rate limited or offline — retried on the next poll
		}
	}

	function onNotificationOpen(event: Event) {
		const url = (event as CustomEvent<string>).detail;
		if (typeof url === 'string') {
			goto(normalizeNotificationUrl(url));
		}
	}

	function onWindowFocus() {
		// Focus alone never opens a notification. Only refresh read state and
		// the unread count when the user returns to this tab.
		resyncReadStates();
		scheduleUnreadRefresh();
	}

	function onSearchSubmit(e: Event) {
		const communityReg = /^!([a-zA-Z0-9_]+@[\w-]+(\.[\w-]+)*(\.[a-z]+))$/g;

		// they are trying to search for a community they copied from somewhere,
		// redirect right to it instead of doing a search
		if (communityReg.test(headerSearchText)) {
			e.preventDefault();
			// trim the leading !
			goto(`/${$profile.instance}/c/${headerSearchText.substring(1)}`);
		}
	}

	setAppContext({
		siteMeta,
		navSidebarOpen,
		unreadCount,
		unreadReportCount,
		ctrlBasedHotkeys: getCtrlBasedHotkeys(),
		checkUnread,
		checkUnreadReports,
		screenDimensions: readable({ width: window.innerWidth, height: window.innerHeight }, (set) => {
			function update() {
				const width = window.innerWidth;
				set({ width, height: window.innerHeight });

				// if the screen was really wide, auto-hide on resize once it gets small enough to matter
				if ($sidebarVisible && width < 800) {
					$sidebarVisible = false;
				}
			}

			window.addEventListener('resize', update);
			return () => window.removeEventListener('resize', update);
		}),
		userId: derived(siteMeta, (siteMeta) => {
			return siteMeta.my_user?.local_user_view.person.id ?? null;
		})
	});

	setSettingsContext({
		colorScheme,
		themeHue,
		linkHue,
		upvoteHue,
		downvoteHue,
		themeSaturation,
		nsfwImageHandling,
		nsfwQuickBlur,
		sidebarVisible,
		showRelativeDates,
		pureTheme,
		loadImagesAsWebp,
		feedLayout,
		navSidebarDocked,
		postPreviewLayout,
		postListLayoutContentPreview,
		postCardLayoutLeftAlignedButtons,
		postCardLayoutFrostedGlassBackground,
		commentDefaultSort,
		showModlogWarning,
		showModlogWarningModerated,
		postFilterKeywords,
		markReadOnScroll,
		markReadOnOpen,
		cardWidth,
		fontScale,
		notificationsEnabled,
		upvoteMilestoneNotifications,
		navigationHotkeys
	});

	// the base px values of sheodox-ui's font sizes, re-declared here scaled by
	// the user's text size setting (the originals are px, so they can't be
	// scaled by changing the root font size)
	const sheodoxFontSizes: [string, number][] = [
		['--sx-font-size-1', 10],
		['--sx-font-size-2', 12],
		['--sx-font-size-3', 14],
		['--sx-font-size-4', 16],
		['--sx-font-size-5', 18],
		['--sx-font-size-6', 20],
		['--sx-font-size-7', 24],
		['--sx-font-size-8', 30],
		['--sx-font-size-9', 36],
		['--sx-font-size-10', 48],
		['--sx-font-size-11', 60],
		['--sx-font-size-12', 72]
	];

	function applyDensitySettings(cardWidth: number, fontScale: number) {
		cssVariables.update((vars) => ({
			...vars,
			'--card-max-width': `${cardWidth}rem`,
			'--font-scale': `${fontScale / 100}`,
			...Object.fromEntries(sheodoxFontSizes.map(([name, px]) => [name, `calc(${px}px * var(--font-scale, 1))`]))
		}));
	}

	$: applyDensitySettings($cardWidth, $fontScale);

	$: instanceText = $profile.username ? `${$profile.username}@${$profile.instance}` : $profile.instance;

	const unreadPollMS = 1000 * 60 * 15;
	// if you're a moderator you want to be alerted of stuff faster
	const unreadReportPollMS = 1000 * 60 * 1;
	const polls = new PollController<string>(),
		inboxNotificationCoordinator = new InboxNotificationCoordinator();
	let pollingMounted = false,
		headerResizeObserver: ResizeObserver,
		destroyFreezeDiagnostics: (() => void) | undefined,
		notificationActionUnlisten: (() => Promise<void>) | undefined,
		notificationLayoutDestroyed = false;

	function syncPolling(scope: string, activeClient: typeof client, active: boolean): void {
		const change = polls.sync(scope, activeClient, active, [
			{ intervalMS: unreadPollMS, callback: () => void checkUnread() },
			{ intervalMS: unreadReportPollMS, callback: () => void checkUnreadReports() },
			{ intervalMS: unreadPollMS, callback: () => void checkMilestones() }
		]);
		if (change === 'unchanged') {
			return;
		}
		unreadRequestSequence++;
		reportRequestSequence++;
		if (change === 'identity') {
			$unreadCount = 0;
			$unreadReportCount = 0;
			if (active) {
				void checkUnread();
				void checkUnreadReports();
			}
		}
		// A client-only replacement keeps the current counters and waits for
		// the next scheduled poll instead of flickering and refetching immediately.
	}

	$: if (pollingMounted) {
		syncPolling(currentNotificationScope, client, !!jwt);
	}

	onMount(async () => {
		notificationLayoutDestroyed = false;
		milestonesInitialized = true;
		destroyFreezeDiagnostics = installFreezeDiagnostics();
		clearPendingNotificationUrls();
		window.addEventListener(NOTIFICATION_OPEN_EVENT, onNotificationOpen);
		if (isTauri) {
			try {
				const { onAction } = await import('@tauri-apps/plugin-notification');
				if (notificationLayoutDestroyed) {
					return;
				}
				const listener = await onAction((event) => {
					window.focus();
					const url = notificationActionUrl(event.actionId, event.notification?.extra);
					if (url) {
						openNotificationUrl(url);
					}
				});
				if (notificationLayoutDestroyed) {
					void listener.unregister().catch(() => {});
					return;
				}
				notificationActionUnlisten = () => listener.unregister();
			} catch {
				// Notification actions are unavailable on this platform; the
				// in-app notification dropdown remains fully usable.
			}
		}
		// track the height of the header, wanted for some styling in various places
		// where fixed/absolutely positioned elements need to be below the header (which is fixed)
		const header = document.querySelector('header');
		if (header) {
			headerResizeObserver = new ResizeObserver((entries) => {
				const height = entries.at(0)?.borderBoxSize[0].blockSize;
				recordDiagnostic('header-resize', { height: height ?? -1 });
				cssVariables.update((v) => {
					return { ...v, '--app-header-height': `${height || 45}px` };
				});
			});
			headerResizeObserver.observe(header);
		}

		// if they want the sidebar to stay open, start with it open
		$navSidebarOpen = $navSidebarDocked;

		// returning to the tab refreshes read state without opening posts
		window.addEventListener('focus', onWindowFocus);

		pollingMounted = true;
		syncPolling(currentNotificationScope, client, !!jwt);
	});

	onDestroy(() => {
		notificationLayoutDestroyed = true;
		pollingMounted = false;
		polls.destroy();
		unreadRequestSequence++;
		reportRequestSequence++;
		headerResizeObserver?.disconnect();
		destroyFreezeDiagnostics?.();
		window.removeEventListener('focus', onWindowFocus);
		window.removeEventListener(NOTIFICATION_OPEN_EVENT, onNotificationOpen);
		if (notificationActionUnlisten) {
			void notificationActionUnlisten().catch(() => {});
		}
	});

	function onHeaderTitleClick() {
		// todo: try doing something more granular that doesn't invalidate siteMeta.
		// This is here so you can click the header title while on the home page already and have it refresh the feed,
		// otherwise if the URL doesn't change it won't refresh. Clear the timeline cache so invalidation cannot restore it.
		clearFeedCache();
		invalidateAll();
	}
</script>
