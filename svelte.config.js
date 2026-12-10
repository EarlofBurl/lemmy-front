import adapterAuto from '@sveltejs/adapter-auto';
import adapterNode from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/kit/vite';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	// Consult https://kit.svelte.dev/docs/integrations#preprocessors
	// for more information about preprocessors
	preprocess: vitePreprocess(),

	kit: {
		adapter: process.env.ALEXANDRITE_RUN_IN_NODE === 'true' ? adapterNode() : adapterAuto(),
		env: {
			publicPrefix: 'ALEXANDRITE_'
		},
		csp: {
			directives: {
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
