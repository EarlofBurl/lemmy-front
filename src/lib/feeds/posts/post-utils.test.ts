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

	it('derives the embeddable /ifr/ url for redgifs ifr links', () => {
		expect(getPlatformEmbedVideoUrl('https://www.redgifs.com/ifr/weeinfamousurutu')).toBe(
			'https://www.redgifs.com/ifr/weeinfamousurutu'
		);
	});

	it('normalizes metadata youtube embed urls to the nocookie host', () => {
		expect(getPlatformEmbedVideoUrl('https://www.youtube.com/embed/xyz123ABC')).toBe(
			'https://www.youtube-nocookie.com/embed/xyz123ABC'
		);
		expect(getPlatformEmbedVideoUrl('https://www.youtube-nocookie.com/embed/xyz123ABC')).toBe(
			'https://www.youtube-nocookie.com/embed/xyz123ABC'
		);
	});

	it('derives youtube /v/ and /live/ urls', () => {
		expect(getPlatformEmbedVideoUrl('https://www.youtube.com/v/xyz123ABC')).toBe(
			'https://www.youtube-nocookie.com/embed/xyz123ABC'
		);
		expect(getPlatformEmbedVideoUrl('https://www.youtube.com/live/xyz123ABC')).toBe(
			'https://www.youtube-nocookie.com/embed/xyz123ABC'
		);
	});

	it('derives peertube watch urls to the embed page', () => {
		expect(getPlatformEmbedVideoUrl('https://framatube.org/videos/watch/c5e80814-7b1d-4b8c-8c7b-7f061bd7f87b')).toBe(
			'https://framatube.org/videos/embed/c5e80814-7b1d-4b8c-8c7b-7f061bd7f87b'
		);
	});

	it('derives peertube /w/ short urls to the embed page', () => {
		expect(getPlatformEmbedVideoUrl('https://tilvids.club/w/qrqw21Shpof1iCDyHUCDWc')).toBe(
			'https://tilvids.club/videos/embed/qrqw21Shpof1iCDyHUCDWc'
		);
	});

	it('passes through peertube embed metadata urls from any instance', () => {
		expect(getPlatformEmbedVideoUrl('https://peertube.example/videos/embed/abc123')).toBe(
			'https://peertube.example/videos/embed/abc123'
		);
	});

	it('derives odysee content urls to the embed form', () => {
		expect(getPlatformEmbedVideoUrl('https://odysee.com/@Odysee:8/nomoreads:f')).toBe(
			'https://odysee.com/$/embed/@Odysee:8/nomoreads:f'
		);
	});

	it('passes through odysee embed urls', () => {
		expect(getPlatformEmbedVideoUrl('https://odysee.com/$/embed/@Odysee:8/nomoreads:f')).toBe(
			'https://odysee.com/$/embed/@Odysee:8/nomoreads:f'
		);
	});

	it('recognizes vimeo player metadata urls', () => {
		expect(getPlatformEmbedVideoUrl('https://player.vimeo.com/video/123456789')).toBe(
			'https://player.vimeo.com/video/123456789'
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

describe('redgifs handling', () => {
	// redgifs media mp4s reject <video> requests with a foreign Referer, so
	// redgifs posts must always use their /ifr/ iframe player
	it('uses the ifr iframe player instead of the hotlink-protected metadata mp4', () => {
		const a = makePostAssertions({
			post: {
				url: 'https://www.redgifs.com/watch/xyz123',
				embed_video_url: 'https://media.redgifs.com/SomeName-silent.mp4'
			},
			creator: { id: 1 }
		} as unknown as PostView);
		expect(a.videoFileUrl).toBeUndefined();
		expect(a.embedVideoUrl).toBe('https://www.redgifs.com/ifr/xyz123');
		expect(a.has.video).toBe(true);
	});

	it('derives the ifr player from metadata when the url has none', () => {
		const a = makePostAssertions({
			post: {
				url: 'https://www.redgifs.com/watch/xyz123',
				embed_video_url: 'https://www.redgifs.com/ifr/xyz123'
			},
			creator: { id: 1 }
		} as unknown as PostView);
		expect(a.videoFileUrl).toBeUndefined();
		expect(a.embedVideoUrl).toBe('https://www.redgifs.com/ifr/xyz123');
	});

	it('treats direct media.redgifs.com mp4 links as unplayable', () => {
		const a = makePostAssertions({
			post: { url: 'https://media.redgifs.com/SomeName-silent.mp4' },
			creator: { id: 1 }
		} as unknown as PostView);
		expect(a.videoFileUrl).toBeUndefined();
		expect(a.embedVideoUrl).toBeUndefined();
		expect(a.has.video).toBe(false);
	});
});

describe('makePostAssertions video detection', () => {
	function pvWith(url?: string, embed_video_url?: string): PostView {
		return { post: { url, embed_video_url }, creator: { id: 1 } } as unknown as PostView;
	}

	it('normalizes metadata youtube embed urls to nocookie (no www.www)', () => {
		const a = makePostAssertions(
			pvWith('https://www.youtube.com/watch?v=xyz123ABC', 'https://www.youtube.com/embed/xyz123ABC')
		);
		expect(a.has.video).toBe(true);
		expect(a.embedVideoUrl).toBe('https://www.youtube-nocookie.com/embed/xyz123ABC');
		expect(a.embedVideoUrl).not.toContain('www.www');
	});

	it('derives youtube embed from url when metadata is missing', () => {
		const a = makePostAssertions(pvWith('https://www.youtube.com/watch?v=U0w8fKxhHXc'));
		expect(a.has.video).toBe(true);
		expect(a.embedVideoUrl).toBe('https://www.youtube-nocookie.com/embed/U0w8fKxhHXc');
	});

	it('plays non-redgifs metadata mp4s natively', () => {
		const a = makePostAssertions(
			pvWith('https://example.com/watch/123', 'https://peertube.example/videos/embed/123.mp4')
		);
		expect(a.videoFileUrl).toBe('https://peertube.example/videos/embed/123.mp4');
		expect(a.embedVideoUrl).toBeUndefined();
		expect(a.has.video).toBe(true);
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
