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
				// iframes are only used for video embeds (PostVideo), keep the
				// allowlist limited to the supported embed platforms
				'frame-src': [
					'https://www.youtube-nocookie.com',
					'https://www.youtube.com',
					'https://www.redgifs.com',
					'https://player.vimeo.com'
				]
			}
		}
	}
};

export default config;
