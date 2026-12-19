<style>
	h2 {
		font-size: var(--sx-font-size-8);
		margin-bottom: 0;
	}
	p {
		font-size: var(--sx-font-size-4);
	}
	.version {
		font-family: monospace;
	}
	table {
		border-collapse: collapse;
		width: 100%;
	}
	th,
	td {
		border-bottom: 1px solid var(--sx-gray-transparent-dark);
		padding: 0.45rem;
		text-align: left;
		vertical-align: top;
	}
</style>

<Title title="About" />

<Layout size="narrow">
	<div class="has-inline-links">
		<h1 class="sx-font-size-9">About Fedi-Front</h1>
		<p>
			This is <strong>Fedi-Front</strong>, a personal, self-hosted web frontend for
			<a href="https://join-lemmy.org/">Lemmy</a> and
			<ExternalLink href="https://join.piefed.social/">PieFed</ExternalLink>. Its whole look and feel is borrowed from
			<ExternalLink href="https://github.com/sheodox/alexandrite">Alexandrite</ExternalLink> — this site would not exist
			without it.
		</p>

		<h2 id="support-matrix">Backend support</h2>
		<p>
			Detected on this instance: <strong>{softwareProfile.software} / {softwareProfile.api}</strong>
			{softwareProfile.version ? ` (${softwareProfile.version})` : ''}
		</p>
		<table>
			<thead>
				<tr><th>Area</th><th>Lemmy v3</th><th>PieFed Alpha</th><th>Lemmy v4</th></tr>
			</thead>
			<tbody>
				<tr><td>Browsing, login, votes and read state</td><td>Yes</td><td>Yes</td><td>Detected only</td></tr>
				<tr><td>Posts, comments, communities and blocks</td><td>Yes</td><td>Yes</td><td>Not yet</td></tr>
				<tr><td>Private messages and editor image upload</td><td>Yes</td><td>Yes</td><td>Not yet</td></tr>
				<tr><td>Reports, modlog and moderation</td><td>Yes</td><td>Not yet</td><td>Not yet</td></tr>
				<tr><td>Account settings</td><td>Yes</td><td>Partial</td><td>Not yet</td></tr>
				<tr><td>Registration</td><td>Yes</td><td>Not yet</td><td>Not yet</td></tr>
				<tr><td>Native polls, topics/feeds, flairs and reactions</td><td>No</td><td>Not yet</td><td>Not yet</td></tr>
			</tbody>
		</table>
		<p>
			This is a preview. Unsupported actions are hidden where possible; direct visits to unsupported pages show a clear
			message. PieFed write paths still need validation against each target instance. Account settings are partial;
			hide-read is stored locally and applies only to the personal feed so PieFed’s server-wide flag remains untouched.
		</p>
		{#if softwareProfile.warning}
			<p><strong>Detection warning:</strong> {softwareProfile.warning}</p>
		{/if}

		<h2>Alexandrite, the original</h2>
		<p>
			Alexandrite is built by <ExternalLink href="https://sheodox.com/">sheodox</ExternalLink>, and it is a wonderful
			desktop-first alternative UI for Lemmy. If you want to request features or report issues there, submit an issue on
			its
			<ExternalLink href="https://github.com/sheodox/alexandrite/issues">GitHub repository</ExternalLink>!
		</p>

		<p>
			Come join the community at <a href="/{$profile.instance}/c/alexandrite@lemmy.world">!alexandrite@lemmy.world</a>.
		</p>

		<h2>Support the original developer</h2>
		<p>
			A lot of love and effort went into Alexandrite, and most of this site is that work. If you like this frontend,
			please consider supporting the original author — tip
			<ExternalLink href="https://www.buymeacoffee.com/sheodox">sheodox on Buy me a coffee</ExternalLink>. Any support
			is appreciated, either financially or by sharing the site with your friends!
		</p>

		<ExternalLink href="https://www.buymeacoffee.com/sheodox">
			<img
				src="/buy_me_a_coffee.png"
				alt="Buy Me A Coffee"
				style="height: 40px !important;width: 144.6px !important;"
			/>
		</ExternalLink>

		<p>Lemmy, PieFed and their instances do the heavy lifting — remember to support them too!</p>

		<h2>About this fork</h2>
		<p>
			Fedi-Front is a
			<ExternalLink href="https://github.com/EarlofBurl/lemmy-front">public fork of Alexandrite</ExternalLink>
			(AGPL-3.0, like upstream) maintained for personal self-hosting. On top of the original it adds the reading flow, timeline
			persistence, inline media embedding, curated theme presets, a feed keyword filter, an optional login gate and the multi-backend
			preview.
		</p>

		<h2>The Alexandrite name</h2>
		<p>
			Alexandrite is the name of the gem stone in the original author's wife's wedding ring. Fedi-Front keeps the
			upstream credit and license while using a name that also covers PieFed.
		</p>

		<p><strong>Have a great day!</strong></p>

		<h2>Version</h2>

		<p>
			<!-- linting doesn't recognize this, but all the other types know it's defined -->
			<!-- svelte-ignore missing-declaration -->
			<!-- eslint-disable-next-line no-undef -->
			Based on Alexandrite version <span class="sx-badge-gray m-0 version">{__ALEXANDRITE_VERSION__}</span>
		</p>
		<p>
			<ExternalLink href="https://github.com/EarlofBurl/lemmy-front">View this fork's source code</ExternalLink> or
			<ExternalLink href="https://github.com/sheodox/alexandrite/releases">the upstream release history</ExternalLink>.
		</p>
	</div>
</Layout>

<script lang="ts">
	import { Layout, ExternalLink } from 'sheodox-ui';
	import { profile } from '$lib/profiles/profiles';
	import Title from '$lib/Title.svelte';
	import { getSoftwareProfile, normalizeHost, softwareProfiles } from '$lib/piefed/software';

	$: softwareProfile = $softwareProfiles[normalizeHost($profile.instance)] ?? getSoftwareProfile($profile.instance);
</script>
