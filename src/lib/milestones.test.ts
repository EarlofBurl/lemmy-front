import { describe, it, expect } from 'vitest';
import { crossedMilestones, SCORE_MILESTONES } from './milestones';

describe('crossedMilestones', () => {
	it('detects the first crossed milestone', () => {
		expect(crossedMilestones([{ key: 'post:1', upvotes: 7 }], {})).toEqual([{ key: 'post:1', milestone: 5 }]);
	});

	it('detects the highest newly crossed milestone when several are passed at once', () => {
		expect(crossedMilestones([{ key: 'post:1', upvotes: 120 }], {})).toEqual([{ key: 'post:1', milestone: 100 }]);
	});

	it('does not re-notify an already notified milestone', () => {
		expect(crossedMilestones([{ key: 'post:1', upvotes: 12 }], { 'post:1': 10 })).toEqual([]);
	});

	it('notifies the next milestone after the last notified one', () => {
		expect(crossedMilestones([{ key: 'post:1', upvotes: 60 }], { 'post:1': 10 })).toEqual([
			{ key: 'post:1', milestone: 50 }
		]);
	});

	it('handles posts and comments independently', () => {
		const items = [
			{ key: 'post:1', upvotes: 1000 },
			{ key: 'comment:2', upvotes: 5 }
		];
		expect(crossedMilestones(items, {})).toEqual([
			{ key: 'post:1', milestone: 1000 },
			{ key: 'comment:2', milestone: 5 }
		]);
	});

	it('ignores items below all milestones', () => {
		expect(crossedMilestones([{ key: 'post:1', upvotes: 4 }], {})).toEqual([]);
	});

	it('has the expected milestone list', () => {
		expect(SCORE_MILESTONES).toEqual([5, 10, 50, 100, 1000]);
	});
});
