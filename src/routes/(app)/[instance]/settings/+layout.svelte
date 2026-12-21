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
</style>

<Title title="Settings" />
<Layout size="medium" cl="mb-8">
	<h1>Settings</h1>
	<TabStrip {tabs} bind:selectedTab scrollable />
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
	import { Layout } from 'sheodox-ui';
	import Title from '$lib/Title.svelte';
	import TabStrip from '$lib/TabStrip.svelte';
	import { profile } from '$lib/profiles/profiles';
	import { getSoftwareProfile, normalizeHost, profileHasCapability, softwareProfiles } from '$lib/piefed/software';
	import { getSettingsTabs, isServerSettingsPath } from '$lib/settings-tabs';

	$: softwareProfile = $softwareProfiles[normalizeHost($profile.instance)] ?? getSoftwareProfile($profile.instance);
	$: canSaveSettings = profileHasCapability(softwareProfile, 'saveUserSettings');
	$: tabs = getSettingsTabs($profile.instance, {
		loggedIn: !!$profile.jwt,
		canSaveSettings
	});

	let selectedTab = typeof location === 'undefined' ? '' : location.pathname;
	$: isServerSettingsTab = isServerSettingsPath(selectedTab);
</script>
