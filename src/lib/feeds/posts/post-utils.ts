import type { PostView } from 'lemmy-js-client';

// allow the consumer of PostLayout to perform actions on the post (from hotkeys)
export interface PostLayoutAPI {
	upvote: () => Promise<unknown>;
	downvote: () => Promise<unknown>;
	save: () => Promise<unknown>;
}

export function isValidUrl(url?: string): url is string {
	if (!url?.trim()) {
		return false;
	}
	try {
		// must start with http:// or https://
		if (!/^https?:\/\//.test(url)) {
			return false;
		}
		new URL(url);
		return true;
	} catch (e) {
		return false;
	}
}

export function hasImageExtension(url?: string) {
	if (!isValidUrl(url)) {
		return false;
	}

	try {
		const u = new URL(url);
		return /\.(png|jpg|jpeg|webp|gif|avif)$/i.test(u.pathname);
	} catch (e) {
		return false;
	}
}

export function hasVideoExtension(url?: string) {
	if (!isValidUrl(url)) {
		return false;
	}

	try {
		const u = new URL(url);
		return /\.(mp4|webm)$/i.test(u.pathname);
	} catch (e) {
		return false;
	}
}

// extract a youtube video id from any youtube url form
function youTubeId(u: URL): string | null {
	const host = u.hostname.replace(/^www\.|^m\./, '');
	if (host === 'youtu.be') {
		return u.pathname.slice(1).split('/')[0] || null;
	}
	if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
		return u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|v|live)\/([\w-]+)/)?.[1] ?? null;
	}
	return null;
}

// derive an iframe-embeddable video url from well-known video platforms,
// used when the link metadata didn't include embed_video_url. also
// normalizes metadata embed urls (www.youtube.com/embed/..) to the
// privacy-enhanced nocookie host
export function getPlatformEmbedVideoUrl(url?: string): string | undefined {
	if (!isValidUrl(url)) {
		return undefined;
	}
	try {
		const u = new URL(url);
		const host = u.hostname.replace(/^www\.|^m\./, '');

		const ytId = youTubeId(u);
		if (ytId) {
			return `https://www.youtube-nocookie.com/embed/${ytId}`;
		}
		if (host === 'vimeo.com' || host === 'player.vimeo.com') {
			const id = u.pathname.match(/^\/(?:video\/)?(\d+)/)?.[1];
			return id ? `https://player.vimeo.com/video/${id}` : undefined;
		}
		if (host === 'redgifs.com') {
			// the /ifr/ page is made for embedding (no X-Frame-Options), the
			// direct mp4 name can't be derived from the watch slug
			const m = u.pathname.match(/^\/(?:watch|ifr)\/([\w-]+)/i);
			return m ? `https://www.redgifs.com/ifr/${m[1]}` : undefined;
		}
		if (host === 'odysee.com') {
			if (u.pathname.startsWith('/$/embed/')) {
				return url;
			}
			// content urls embed as /$/embed/{claim path}, e.g.
			// /@channel:8/name:f -> /$/embed/@channel:8/name:f
			return /^\/@/.test(u.pathname) ? `https://odysee.com/$/embed${u.pathname}` : undefined;
		}
		// peertube instances live on arbitrary (fediverse) hosts, recognize
		// them by their url patterns. the /w/ page refuses framing (x-frame-
		// options deny) and must be converted to the embed page; short ids
		// work for the embed page as well as full uuids
		const peertubeWatch = u.pathname.match(/^\/videos\/(?:watch|embed)\/([\w-]+)/);
		if (peertubeWatch) {
			return `${u.origin}/videos/embed/${peertubeWatch[1]}`;
		}
		const peertubeShort = u.pathname.match(/^\/w\/([A-Za-z0-9]{6,24})$/);
		if (peertubeShort) {
			return `${u.origin}/videos/embed/${peertubeShort[1]}`;
		}
	} catch (e) {
		return undefined;
	}
	return undefined;
}

// redgifs media files (*.redgifs.com, e.g. media.redgifs.com/xyz-silent.mp4
// from og:video metadata) reject requests with a foreign Referer header, so
// they never play in a <video> tag — redgifs' own /ifr/ iframe player is the
// only reliable way to show them
function redgifsWatchSlug(url?: string): string | undefined {
	if (!isValidUrl(url)) {
		return undefined;
	}
	try {
		const u = new URL(url);
		if (u.hostname.replace(/^www\./, '') !== 'redgifs.com') {
			return undefined;
		}
		return u.pathname.match(/^\/(?:watch|ifr)\/([\w-]+)/i)?.[1];
	} catch (e) {
		return undefined;
	}
}

function isRedgifsUrl(url?: string): boolean {
	if (!isValidUrl(url)) {
		return false;
	}
	try {
		return new URL(url).hostname.replace(/^www\./, '').endsWith('redgifs.com');
	} catch (e) {
		return false;
	}
}

export interface PostAssertions {
	imageSrc?: string;
	// direct video file url (.mp4/.webm) if the post links one
	videoFileUrl?: string;
	// iframe-embeddable video (youtube, peertube, ...) from the link metadata
	embedVideoUrl?: string;
	// existence of certain types of embedded content
	has: {
		image: boolean;
		body: boolean;
		embed: boolean;
		video: boolean;
		any: boolean;
	};
	is: {
		mine: boolean;
		externalLink: boolean;
	};
}

export function makePostAssertions(pv: PostView, myUserId?: number): PostAssertions {
	let imageSrc = pv.post.thumbnail_url;

	if (!imageSrc && hasImageExtension(pv.post.url)) {
		imageSrc = pv.post.url;
	}

	// link metadata often lacks embed_video_url for youtube etc., derive it.
	// redgifs' og:video metadata is a hotlink-protected mp4 no <video> tag
	// can play, so redgifs posts always use their /ifr/ iframe player
	const isRedgifsPost = isRedgifsUrl(pv.post.url) || isRedgifsUrl(pv.post.embed_video_url);
	const redgifSlug = redgifsWatchSlug(pv.post.url) ?? redgifsWatchSlug(pv.post.embed_video_url);
	// direct video files (from the link or og:video metadata) play natively;
	// redgifs media is hotlink-protected and never plays in a <video> tag
	const videoFileUrl =
		!isRedgifsPost && hasVideoExtension(pv.post.url)
			? pv.post.url
			: !isRedgifsPost && hasVideoExtension(pv.post.embed_video_url)
			? pv.post.embed_video_url
			: undefined;
	// iframe players only for platforms we know how to embed; arbitrary
	// og:video metadata is not iframed
	const rawEmbedVideoUrl = isRedgifsPost
		? redgifSlug
			? `https://www.redgifs.com/ifr/${redgifSlug}`
			: undefined
		: getPlatformEmbedVideoUrl(pv.post.embed_video_url) || getPlatformEmbedVideoUrl(pv.post.url) || undefined;
	const embedVideoUrl = videoFileUrl ? undefined : rawEmbedVideoUrl;

	const hasParts = {
		image: !!imageSrc,
		body: !!pv.post.body?.trim(),
		embed: !!pv.post.embed_title,
		video: !!videoFileUrl || !!embedVideoUrl
	};

	return {
		imageSrc,
		videoFileUrl,
		embedVideoUrl,
		// assertions about embedded contents
		has: {
			...hasParts,
			// whether the post has any of the types of content that a post can contain
			any: Object.values(hasParts).some((has) => has)
		},
		is: {
			mine: pv.creator.id === myUserId,
			// if the `url` on a post points to a place we're not already showing. if it's an image on Lemmy and we
			// are just showing an image, don't show the link! but if it's hosted elsewhere with no thumbnail,
			// like some third party image host, or if the thumbnail is just the thumbnail for an article, the url
			// is still useful and we should show it
			externalLink: isValidUrl(pv.post.url) && (!hasImageExtension(pv.post.url) || !pv.post.thumbnail_url)
		}
	};
}
