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

// derive an iframe-embeddable video url from well-known video platforms,
// used when the link metadata didn't include embed_video_url
export function getPlatformEmbedVideoUrl(url?: string): string | undefined {
	if (!isValidUrl(url)) {
		return undefined;
	}
	try {
		const u = new URL(url);
		const host = u.hostname.replace(/^www\.|^m\./, '');

		if (host === 'youtu.be') {
			const id = u.pathname.slice(1).split('/')[0];
			return id ? `https://www.youtube-nocookie.com/embed/${id}` : undefined;
		}
		if (host.endsWith('youtube.com')) {
			const id =
				u.searchParams.get('v') ??
				(u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/embed/') ? u.pathname.split('/')[2] : null);
			return id ? `https://www.youtube-nocookie.com/embed/${id}` : undefined;
		}
		if (host === 'vimeo.com') {
			const id = u.pathname.slice(1).split('/')[0];
			return /^\d+$/.test(id ?? '') ? `https://player.vimeo.com/video/${id}` : undefined;
		}
		if (host === 'redgifs.com') {
			// the /ifr/ page is made for embedding (no X-Frame-Options), the
			// direct mp4 name can't be derived from the watch slug
			const m = u.pathname.match(/^\/(?:watch|ifr)\/([\w-]+)/i);
			return m ? `https://www.redgifs.com/ifr/${m[1]}` : undefined;
		}
	} catch (e) {
		return undefined;
	}
	return undefined;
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

	// link metadata often lacks embed_video_url for youtube etc., derive it;
	// some providers (e.g. redgifs) put a direct mp4 in embed_video_url, which
	// we play natively instead of in an iframe
	const rawEmbedVideoUrl = pv.post.embed_video_url || getPlatformEmbedVideoUrl(pv.post.url) || undefined;
	const videoFileUrl = hasVideoExtension(pv.post.url)
		? pv.post.url
		: rawEmbedVideoUrl && hasVideoExtension(rawEmbedVideoUrl)
		? rawEmbedVideoUrl
		: undefined;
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
