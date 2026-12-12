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
</style>

<Title title="About" />

<Layout size="narrow">
	<div class="has-inline-links">
		<h1 class="sx-font-size-9">About</h1>
		<p>
			This is <strong>lemmy-front</strong>, a personal, self-hosted web frontend for
			<a href="https://join-lemmy.org/">Lemmy</a>. Its whole look and feel is borrowed from
			<ExternalLink href="https://github.com/sheodox/alexandrite">Alexandrite</ExternalLink> — this site would not exist
			without it.
		</p>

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

		<p>Lemmy and its instances do the heavy lifting — remember to support them too!</p>

		<h2>About this fork</h2>
		<p>
			lemmy-front is a
			<ExternalLink href="https://github.com/EarlofBurl/lemmy-front">public fork of Alexandrite</ExternalLink>
			(AGPL-3.0, like upstream) maintained for personal self-hosting. On top of the original it adds the reading flow (scroll-read
			with an unobtrusive read marker, timeline and scroll position persistence), inline media embedding for video posts
			and images, curated theme presets, a feed keyword filter, and an optional login gate for publishing a private instance
			on the internet.
		</p>

		<h2>Why &quot;Alexandrite&quot;</h2>
		<p>
			It's the name of the gem stone in the original author's wife's wedding ring, and he just thinks it looks cool.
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
</script>
