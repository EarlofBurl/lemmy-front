import adapterAuto from '@sveltejs/adapter-auto';
import adapterNode from '@sveltejs/adapter-node';
import adapterStatic from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/kit/vite';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	// Consult https://kit.svelte.dev/docs/integrations#preprocessors
	// for more information about preprocessors
	preprocess: vitePreprocess(),

	kit: {
		// ALEXANDRITE_STATIC=true builds a fully static SPA (for the desktop
		// app via Tauri); the default builds use the node/auto adapters
		adapter:
			process.env.ALEXANDRITE_STATIC === 'true'
				? adapterStatic({ fallback: 'index.html' })
				: process.env.ALEXANDRITE_RUN_IN_NODE === 'true'
				? adapterNode()
				: adapterAuto(),
		env: {
			publicPrefix: 'ALEXANDRITE_'
		},
		csp: {
			// the static (desktop) build is served by the tauri asset protocol,
			// where tauri manages the CSP itself (adding its own nonces); baking
			// the directives as a meta tag there would block tauri's injected
			// scripts. web builds keep the header CSP
			directives:
				process.env.ALEXANDRITE_STATIC === 'true'
					? {}
					: {
							'script-src': ['self'],
							'frame-ancestors': ['none'],
							// embeds (PostVideo) come from youtube, redgifs, vimeo, odysee
							// and arbitrary self-hosted peertube instances, so any https
							// host may be framed; which urls actually become iframes is
							// restricted in post-utils (getPlatformEmbedVideoUrl) to the
							// known video platforms
							'frame-src': ['https:']
					  }
		}
	}
};

export default config;
