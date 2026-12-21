import { describe, expect, it } from 'vitest';
import { createProfileFeedGeneration } from './profile-feed-generation';

describe('profile feed generation guard', () => {
	it('starts at generation 0 and increments on bump', () => {
		const generation = createProfileFeedGeneration();
		expect(generation.current()).toBe(0);
		expect(generation.bump()).toBe(1);
		expect(generation.bump()).toBe(2);
		expect(generation.current()).toBe(2);
	});

	it('captures pathname, query and generation', () => {
		const generation = createProfileFeedGeneration();
		generation.bump();
		const cursor = generation.capture({ pathname: '/lemmy.world/u/alice', query: '?sort=New' });
		expect(cursor).toEqual({ pathname: '/lemmy.world/u/alice', query: '?sort=New', generation: 1 });
	});

	it('accepts a result while route and generation are unchanged', () => {
		const generation = createProfileFeedGeneration();
		const cursor = generation.capture({ pathname: '/lemmy.world/u/alice', query: '?sort=New' });
		expect(generation.isCurrent(cursor, { pathname: '/lemmy.world/u/alice', query: '?sort=New' })).toBe(true);
	});

	it('rejects a result after a refresh/data change/destroy bumped the generation', () => {
		const generation = createProfileFeedGeneration();
		const cursor = generation.capture({ pathname: '/lemmy.world/u/alice', query: '?sort=New' });
		generation.bump();
		expect(generation.isCurrent(cursor, { pathname: '/lemmy.world/u/alice', query: '?sort=New' })).toBe(false);
	});

	it('rejects a result when the pathname changed', () => {
		const generation = createProfileFeedGeneration();
		const cursor = generation.capture({ pathname: '/lemmy.world/u/alice', query: '' });
		expect(generation.isCurrent(cursor, { pathname: '/lemmy.world/u/bob', query: '' })).toBe(false);
	});

	it('rejects a result when the query changed', () => {
		const generation = createProfileFeedGeneration();
		const cursor = generation.capture({ pathname: '/lemmy.world/u/alice', query: '?sort=New' });
		expect(generation.isCurrent(cursor, { pathname: '/lemmy.world/u/alice', query: '?sort=Top' })).toBe(false);
	});

	it('only the latest generation is current after several bumps', () => {
		const generation = createProfileFeedGeneration();
		const location = { pathname: '/lemmy.world/u/alice', query: '' };
		const first = generation.capture(location);
		generation.bump();
		const second = generation.capture(location);
		generation.bump();
		const third = generation.capture(location);
		expect(generation.isCurrent(first, location)).toBe(false);
		expect(generation.isCurrent(second, location)).toBe(false);
		expect(generation.isCurrent(third, location)).toBe(true);
	});

	it('keeps instances independent', () => {
		const a = createProfileFeedGeneration();
		const b = createProfileFeedGeneration();
		a.bump();
		const location = { pathname: '/lemmy.world/u/alice', query: '' };
		const cursorB = b.capture(location);
		expect(b.isCurrent(cursorB, location)).toBe(true);
		expect(a.isCurrent(cursorB, location)).toBe(false);
	});
});
