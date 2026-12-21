<style>
	div :global(h2) {
		margin-top: var(--sx-spacing-6);
		margin-bottom: var(--sx-spacing-2);
	}
	.settings-storage-hint {
		margin: var(--sx-spacing-3) 0 0;
		color: var(--sx-gray-transparent-lighter-text);
		font-size: var(--sx-font-size-2);
	}
	.settings-tab-scroller {
		max-width: 100%;
		overflow-x: auto;
		overflow-y: hidden;
		overscroll-behavior-x: contain;
	}
	.settings-tab-scroller :global(.tab-list) {
		width: max-content;
		min-width: 100%;
		flex-wrap: nowrap;
	}
	.settings-tab-scroller :global(.tab-list) :global(li) {
		flex: 0 0 auto;
	}
	.settings-tab-scroller :global(.tab-list) :global(.button) {
		white-space: nowrap;
	}
</style>

<Title title="Settings" />
<Layout size="medium" cl="mb-8">
	<h1>Settings</h1>
	<div class="settings-tab-scroller" bind:this={tabScroller}>
		<LinkTabList {tabs} {selectedTab} />
	</div>
	<p class="settings-storage-hint">
		{#if isServerSettingsTab}
			Server settings — changes are saved to your account on {$profile.instance}.
		{:else}
			Local settings — stored for this browser/profile only; they do not change your server account.
		{/if}
	</p>
	<div class="mt-4">
		<slot />
	</div>
</Layout>

<script lang="ts">
	import { Layout, LinkTabList } from 'sheodox-ui';
	import Title from '$lib/Title.svelte';
	import { afterNavigate } from '$app/navigation';
	import { onMount, tick } from 'svelte';
	import { profile } from '$lib/profiles/profiles';
	import { getSoftwareProfile, normalizeHost, profileHasCapability, softwareProfiles } from '$lib/piefed/software';
	import { getSettingsTabs, isServerSettingsPath } from '$lib/settings-tabs';

	$: softwareProfile = $softwareProfiles[normalizeHost($profile.instance)] ?? getSoftwareProfile($profile.instance);
	$: canSaveSettings = profileHasCapability(softwareProfile, 'saveUserSettings');
	$: tabs = getSettingsTabs($profile.instance, {
		loggedIn: !!$profile.jwt,
		canSaveSettings
	});

	let selectedTab = location.pathname;
	let tabScroller: HTMLDivElement | undefined;
	$: isServerSettingsTab = isServerSettingsPath(selectedTab);

	afterNavigate(() => {
		selectedTab = location.pathname;
	});

	onMount(() => {
		window.addEventListener('resize', scrollSelectedTabIntoView);
		return () => window.removeEventListener('resize', scrollSelectedTabIntoView);
	});

	// Scroll only the tab strip's horizontal offset. Using scrollIntoView here
	// could also move the page vertically when a settings route is opened.
	$: if (tabScroller && selectedTab && tabs) {
		void tick().then(scrollSelectedTabIntoView);
	}

	function scrollSelectedTabIntoView() {
		if (!tabScroller) {
			return;
		}
		const selected = tabScroller.querySelector<HTMLElement>('a.selected');
		if (!selected) {
			return;
		}

		const scrollerBounds = tabScroller.getBoundingClientRect();
		const selectedBounds = selected.getBoundingClientRect();
		if (selectedBounds.left < scrollerBounds.left) {
			tabScroller.scrollLeft -= scrollerBounds.left - selectedBounds.left;
		} else if (selectedBounds.right > scrollerBounds.right) {
			tabScroller.scrollLeft += selectedBounds.right - scrollerBounds.right;
		}
	}
</script>
