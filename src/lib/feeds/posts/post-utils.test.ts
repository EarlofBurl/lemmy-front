import { describe, expect, it } from 'vitest';
import { getPlatformEmbedVideoUrl, hasVideoExtension, makePostAssertions } from './post-utils';
import type { PostView } from 'lemmy-js-client';

describe('getPlatformEmbedVideoUrl', () => {
	it('derives youtube watch urls', () => {
		expect(getPlatformEmbedVideoUrl('https://www.youtube.com/watch?v=U0w8fKxhHXc')).toBe(
			'https://www.youtube-nocookie.com/embed/U0w8fKxhHXc'
		);
	});
	it('derives youtu.be short urls', () => {
		expect(getPlatformEmbedVideoUrl('https://youtu.be/U0w8fKxhHXc?t=42')).toBe(
			'https://www.youtube-nocookie.com/embed/U0w8fKxhHXc'
		);
	});
	it('derives youtube shorts', () => {
		expect(getPlatformEmbedVideoUrl('https://www.youtube.com/shorts/abc123XYZ')).toBe(
			'https://www.youtube-nocookie.com/embed/abc123XYZ'
		);
	});
	it('derives vimeo urls', () => {
		expect(getPlatformEmbedVideoUrl('https://vimeo.com/123456789')).toBe('https://player.vimeo.com/video/123456789');
	});
	it('returns undefined for non-video links', () => {
		expect(getPlatformEmbedVideoUrl('https://example.com/article')).toBeUndefined();
		expect(getPlatformEmbedVideoUrl('https://lemmy.world/post/123')).toBeUndefined();
		expect(getPlatformEmbedVideoUrl(undefined)).toBeUndefined();
	});

	it('derives the embeddable /ifr/ url for redgifs watch links', () => {
		expect(getPlatformEmbedVideoUrl('https://www.redgifs.com/watch/weeinfamousurutu')).toBe(
			'https://www.redgifs.com/ifr/weeinfamousurutu'
		);
	});
});

describe('hasVideoExtension', () => {
	it('detects direct video files', () => {
		expect(hasVideoExtension('https://example.com/clip.mp4')).toBe(true);
		expect(hasVideoExtension('https://example.com/clip.webm?x=1')).toBe(true);
		expect(hasVideoExtension('https://example.com/image.png')).toBe(false);
	});
});

describe('gif handling', () => {
	it('treats .gif urls as images so they autoplay inline', async () => {
		const { hasImageExtension } = await import('./post-utils');
		expect(hasImageExtension('https://lemmy.world/pictrs/image/61dabcff.gif')).toBe(true);
		expect(hasImageExtension('https://example.com/anim.GIF')).toBe(true);
		expect(hasImageExtension('https://example.com/page.html')).toBe(false);
	});
});

describe('mp4 in embed_video_url', () => {
	it('is played as a native video file, not in an iframe', () => {
		const a = makePostAssertions({
			post: { url: 'https://www.redgifs.com/watch/xyz', embed_video_url: 'https://thumbs.redgifs.com/xyz.mp4' },
			creator: { id: 1 }
		} as unknown as PostView);
		expect(a.videoFileUrl).toBe('https://thumbs.redgifs.com/xyz.mp4');
		expect(a.embedVideoUrl).toBeUndefined();
		expect(a.has.video).toBe(true);
	});
});

describe('makePostAssertions video detection', () => {
	function pvWith(url?: string, embed_video_url?: string): PostView {
		return { post: { url, embed_video_url }, creator: { id: 1 } } as unknown as PostView;
	}

	it('uses metadata embed_video_url when present', () => {
		const a = makePostAssertions(pvWith('https://example.com/page', 'https://www.youtube.com/embed/xyz'));
		expect(a.has.video).toBe(true);
		expect(a.embedVideoUrl).toBe('https://www.youtube.com/embed/xyz');
	});

	it('derives youtube embed from url when metadata is missing', () => {
		const a = makePostAssertions(pvWith('https://www.youtube.com/watch?v=U0w8fKxhHXc'));
		expect(a.has.video).toBe(true);
		expect(a.embedVideoUrl).toBe('https://www.youtube-nocookie.com/embed/U0w8fKxhHXc');
	});

	it('detects direct video files', () => {
		const a = makePostAssertions(pvWith('https://example.com/clip.mp4'));
		expect(a.has.video).toBe(true);
		expect(a.videoFileUrl).toBe('https://example.com/clip.mp4');
	});

	it('plain links are not videos', () => {
		expect(makePostAssertions(pvWith('https://example.com/article')).has.video).toBe(false);
	});
});
