import { beforeEach, describe, expect, it } from 'vitest';
import Markdown from './Markdown.svelte';
import { instance } from './profiles/profiles';

const MarkdownSSR = Markdown as typeof Markdown & {
	render(props: { md: string; noImages: boolean }): { html: string };
};

function render(md: string, noImages = false): string {
	// Svelte's SSR render API is not included in the client component typings.
	return MarkdownSSR.render({ md, noImages }).html;
}

beforeEach(() => {
	instance.set('lemmy.world');
});

describe('Markdown renderer fixtures', () => {
	it('renders local user and community linkify links', () => {
		const html = render('@alice@example.com and !science@example.com');
		expect(html).toContain('href="/lemmy.world/u/alice@example.com"');
		expect(html).toContain('href="/lemmy.world/c/science@example.com"');
	});

	it('opens external links in a new tab and preserves typographer output', () => {
		const html = render('"Hello" https://example.com');
		expect(html).toContain('target="_blank"');
		expect(html).toContain('href="https://example.com"');
		expect(html).toMatch(/“|&ldquo;|&quot;/);
	});

	it('preserves spoilers, subscript and superscript plugins', () => {
		const html = render(':::spoiler Secret\nH~2~O and X^2^\n:::');
		expect(html).toContain('<details>');
		expect(html).toContain('<summary> Secret </summary>');
		expect(html).toContain('H<sub>2</sub>O');
		expect(html).toContain('X<sup>2</sup>');
	});

	it('preserves footnote and ruby plugins', () => {
		const footnote = render('Text[^1]\n\n[^1]: Footnote text');
		expect(footnote).toContain('Footnote text');
		expect(footnote).toContain('footnote');
		expect(render('{Han|かん}')).toContain('<ruby>Han<rt>かん</rt></ruby>');
	});

	it('preserves ordered-list marker values', () => {
		const html = render('3. three\n4. four');
		expect(html).toContain('<li value="3">');
	});

	it('marks custom emoji images and can disable all images', () => {
		const source = '![party](https://example.com/party.png "emoji party")';
		expect(render(source)).toContain('class="custom-emoji"');
		expect(render(source, true)).not.toContain('<img');
	});

	it('does not emit clickable javascript links', () => {
		expect(render('[bad](javascript:alert(1))')).not.toMatch(/href\s*=\s*["']javascript:/i);
	});

	it('renders large untrusted smartquotes and linkify input within the test budget', () => {
		const input = `${'a"'.repeat(20_000)} https://example.com/${'x'.repeat(50_000)}`;
		const html = render(input);
		expect(html.length).toBeGreaterThan(50_000);
		expect(html).toContain('https://example.com/');
	}, 10_000);
});
