import type { PostView } from 'lemmy-js-client';
import type { ContentView } from './content-views';

/*
 * Local post filter: hides posts from feeds whose title, url, community or
 * creator matches one of the configured keywords. One keyword per line,
 * /regex/ syntax is supported, plain text is a case-insensitive substring.
 */

interface KeywordMatcher {
	test: (s: string) => boolean;
}

export function parseFilterKeywords(raw: string): KeywordMatcher[] {
	return raw
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean)
		.map((keyword) => {
			if (keyword.startsWith('/') && keyword.lastIndexOf('/') > 0) {
				const lastSlash = keyword.lastIndexOf('/');
				try {
					const re = new RegExp(keyword.slice(1, lastSlash), 'i');
					return { test: (s: string) => re.test(s) };
				} catch {
					// invalid regex, fall through to plain substring match
				}
			}
			const needle = keyword.toLowerCase();
			return { test: (s: string) => s.toLowerCase().includes(needle) };
		});
}

export function isPostFiltered(view: PostView, matchers: KeywordMatcher[]): boolean {
	const haystack = [
		view.post.name,
		view.post.url ?? '',
		view.community.name,
		view.community.title,
		view.creator.name
	].join('\n');
	return matchers.some((m) => m.test(haystack));
}

export function filterContentViews(views: ContentView[], rawKeywords: string): ContentView[] {
	const matchers = parseFilterKeywords(rawKeywords);
	if (matchers.length === 0) {
		return views;
	}
	return views.filter((v) => !(v.type === 'post' && isPostFiltered(v.view, matchers)));
}
