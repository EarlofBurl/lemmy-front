import { describe, expect, it } from 'vitest';
import { filterContentViews, isPostFiltered, parseFilterKeywords } from './feed-filter';
import type { ContentView, ContentViewPost } from './content-views';
import type { PostView } from 'lemmy-js-client';

function fakePostView(overrides: Partial<PostView['post']> & { community?: string; creator?: string }): PostView {
	return {
		post: { id: 1, name: 'Hello World', url: 'https://example.com', ...overrides } as PostView['post'],
		community: { name: overrides.community ?? 'general', title: overrides.community ?? 'general' },
		creator: { name: overrides.creator ?? 'someone' }
	} as unknown as PostView;
}

function fakeCV(pv: PostView): ContentView {
	return {
		type: 'post',
		id: pv.post.id,
		score: 0,
		published: '',
		communityId: 1,
		instanceId: 1,
		view: pv
	} as ContentViewPost;
}

describe('parseFilterKeywords', () => {
	it('parses plain keywords case-insensitively', () => {
		const [m] = parseFilterKeywords('  Politics ');
		expect(m.test('US POLITICS news')).toBe(true);
		expect(m.test('cooking')).toBe(false);
	});

	it('supports /regex/ syntax', () => {
		const [m] = parseFilterKeywords('/^meme/i');
		expect(m.test('Memepost')).toBe(true);
		expect(m.test('not a meme')).toBe(false);
	});

	it('falls back to substring for invalid regex', () => {
		const [m] = parseFilterKeywords('/[invalid/');
		expect(m.test('has /[invalid/ inside')).toBe(true);
	});

	it('ignores empty lines', () => {
		expect(parseFilterKeywords('\n\n  \nfoo\n')).toHaveLength(1);
	});
});

describe('isPostFiltered', () => {
	const matchers = parseFilterKeywords('meme\n/politik/i');

	it('matches title, url, community and creator', () => {
		expect(isPostFiltered(fakePostView({ name: 'funny MEME' }), matchers)).toBe(true);
		expect(isPostFiltered(fakePostView({ url: 'https://memes.example/x' }), matchers)).toBe(true);
		expect(isPostFiltered(fakePostView({ community: 'politik' }), matchers)).toBe(true);
		expect(isPostFiltered(fakePostView({ creator: 'Politiker99' }), matchers)).toBe(true);
		expect(isPostFiltered(fakePostView({ name: 'nice post' }), matchers)).toBe(false);
	});
});

describe('filterContentViews', () => {
	it('removes only matching posts, keeps comments', () => {
		const views: ContentView[] = [
			fakeCV(fakePostView({ name: 'meme time' })),
			fakeCV(fakePostView({ name: 'serious discussion' })),
			{ type: 'comment', id: 5 } as never
		];
		const out = filterContentViews(views, 'meme');
		expect(out).toHaveLength(2);
		expect(out.some((v) => v.type === 'comment')).toBe(true);
		expect(out.some((v) => v.type === 'post' && v.view.post.name === 'serious discussion')).toBe(true);
	});

	it('returns views unchanged when no keywords configured', () => {
		const views: ContentView[] = [fakeCV(fakePostView({ name: 'meme time' }))];
		expect(filterContentViews(views, '')).toBe(views);
	});
});
