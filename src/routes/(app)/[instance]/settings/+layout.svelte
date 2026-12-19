<style>
	div :global(h2) {
		margin-top: var(--sx-spacing-6);
		margin-bottom: var(--sx-spacing-2);
	}
</style>

<Title title="Settings" />
<Layout size="medium" cl="mb-8">
	<h1>Settings</h1>
	<LinkTabList {tabs} {selectedTab} />
	<div class="mt-4">
		<slot />
	</div>
</Layout>

<script lang="ts">
	import { Layout, LinkTabList } from 'sheodox-ui';
	import Title from '$lib/Title.svelte';
	import { afterNavigate } from '$app/navigation';
	import { profile } from '$lib/profiles/profiles';
	import { getSoftwareProfile, normalizeHost, profileHasCapability, softwareProfiles } from '$lib/piefed/software';

	$: softwareProfile = $softwareProfiles[normalizeHost($profile.instance)] ?? getSoftwareProfile($profile.instance);
	$: canSaveSettings = profileHasCapability(softwareProfile, 'saveUserSettings');
	$: loggedInTabs = $profile.jwt
		? [
				...(canSaveSettings ? [{ title: 'Account', href: `/${$profile.instance}/settings/lemmy` }] : []),
				{ title: 'Blocks', href: `/${$profile.instance}/settings/blocks` }
		  ]
		: [];

	$: tabs = [
		{
			title: 'Fedi-Front',
			href: `/${$profile.instance}/settings`
		},
		...loggedInTabs
	];

	let selectedTab = location.pathname;

	afterNavigate(() => {
		selectedTab = location.pathname;
	});
</script>
