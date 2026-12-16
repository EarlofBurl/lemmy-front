import { describe, expect, it } from 'vitest';
import { mergeReadState } from './scroll-read';

describe('mergeReadState', () => {
	it('sets server flags for posts not in the overlay yet', () => {
		const current = new Map<number, boolean>();
		const updates = new Map<number, boolean>([
			[1, true],
			[2, false]
		]);
		const out = mergeReadState(current, updates, new Set());
		expect(out.get(1)).toBe(true);
		// server says unread and there is no local entry: no entry needed
		expect(out.has(2)).toBe(false);
	});

	it('returns the same map when nothing changes', () => {
		const current = new Map<number, boolean>([[1, true]]);
		const out = mergeReadState(current, new Map([[1, true]]), new Set());
		expect(out).toBe(current);
	});

	it('overrides stale local entries with the server state', () => {
		const current = new Map<number, boolean>([[1, false]]);
		const out = mergeReadState(current, new Map([[1, true]]), new Set());
		expect(out.get(1)).toBe(true);
	});

	it('pending local toggles win over the server state', () => {
		const current = new Map<number, boolean>([[1, false]]);
		const out = mergeReadState(current, new Map([[1, true]]), new Set([1]));
		expect(out.get(1)).toBe(false);
	});

	it('can mark posts unread again from the server', () => {
		const current = new Map<number, boolean>([[1, true]]);
		const out = mergeReadState(current, new Map([[1, false]]), new Set());
		expect(out.get(1)).toBe(false);
	});
});
