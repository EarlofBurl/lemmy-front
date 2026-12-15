import { describe, it, expect } from 'vitest';
import { escapeNonSequentialListMarkers } from './markdown-utils';

describe('escapeNonSequentialListMarkers', () => {
	it('escapes a descending countdown list and keeps items as separate paragraphs', () => {
		const input = '10. Grizzly Bear\n9. The Feelies\n8. Sufjan Stevens\n1. of Montreal';
		const out = escapeNonSequentialListMarkers(input);
		expect(out).toBe('10\\. Grizzly Bear\n\n9\\. The Feelies\n\n8\\. Sufjan Stevens\n\n1\\. of Montreal');
	});

	it('leaves ascending lists untouched', () => {
		const input = '1. a\n2. b\n3. c';
		expect(escapeNonSequentialListMarkers(input)).toBe(input);
	});

	it('leaves ascending lists with a non-1 start untouched', () => {
		const input = '5. a\n6. b\n7. c';
		expect(escapeNonSequentialListMarkers(input)).toBe(input);
	});

	it('escapes repeated numbers', () => {
		const input = '1. a\n1. b';
		expect(escapeNonSequentialListMarkers(input)).toBe('1\\. a\n\n1\\. b');
	});

	it('escapes gapped numbers', () => {
		const input = '1. a\n3. b';
		expect(escapeNonSequentialListMarkers(input)).toBe('1\\. a\n\n3\\. b');
	});

	it('leaves a single marker line untouched', () => {
		const input = '5. only one';
		expect(escapeNonSequentialListMarkers(input)).toBe(input);
	});

	it('leaves unordered lists untouched', () => {
		const input = '- a\n- b\n- c';
		expect(escapeNonSequentialListMarkers(input)).toBe(input);
	});

	it('supports parenthesis markers', () => {
		const input = '3) c\n2) b\n1) a';
		expect(escapeNonSequentialListMarkers(input)).toBe('3\\) c\n\n2\\) b\n\n1\\) a');
	});

	it('keeps surrounding text intact', () => {
		const input = 'My list:\n\n10. a\n9. b\n\nthanks!';
		expect(escapeNonSequentialListMarkers(input)).toBe('My list:\n\n10\\. a\n\n9\\. b\n\nthanks!');
	});

	it('does not touch markers with more than 3 leading spaces (nested code)', () => {
		const input = '    10. not a list\n    9. also not';
		expect(escapeNonSequentialListMarkers(input)).toBe(input);
	});

	it('does not touch "10." without a space after the marker', () => {
		const input = '10.foo\n9.bar';
		expect(escapeNonSequentialListMarkers(input)).toBe(input);
	});
});
