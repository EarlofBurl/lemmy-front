import { describe, expect, it } from 'vitest';
import {
	defaultSortOptionsFor,
	defaultSortValueFor,
	InboxTypes,
	MainFeedListingOptions,
	postSortOptionsFor
} from './feed-filters';
import { ALPHA_DEFAULT_SORTS, ALPHA_POST_LIST_SORTS } from './piefed/capabilities';

describe('backend-specific sort options', () => {
	it('does not offer unsupported post sorts on PieFed', () => {
		const values = postSortOptionsFor(true).map((option) => option.value);
		expect(values).not.toContain('MostComments');
		expect(values).not.toContain('NewComments');
		expect(values).toContain('TopDay');
		for (const value of values) expect(ALPHA_POST_LIST_SORTS).toContain(value);
	});

	it('keeps the complete Lemmy sort list unchanged', () => {
		expect(postSortOptionsFor(false).some((option) => option.value === 'MostComments')).toBe(true);
	});

	it('limits PieFed default sorts to the settings API enum', () => {
		const values = defaultSortOptionsFor(true).map((option) => option.value);
		expect(values.sort()).toEqual([...ALPHA_DEFAULT_SORTS].sort());
	});

	it('normalizes an unsupported stored default without emitting it', () => {
		expect(defaultSortValueFor('TopDay', true)).toBe('Top');
		expect(defaultSortValueFor('MostComments', true)).toBe('Hot');
		expect(defaultSortValueFor('Active', true)).toBe('Active');
		expect(defaultSortValueFor('TopDay', false)).toBe('TopDay');
	});
});

describe('inbox message status buttons', () => {
	it('keeps the existing query values while labeling the complete inbox view', () => {
		expect(InboxTypes).toEqual([
			{ value: 'All', label: 'Inbox' },
			{ value: 'Unread', label: 'Unread' }
		]);
	});
});

describe('main feed listing buttons', () => {
	it('offers only Subscribed, Local and All', () => {
		expect(MainFeedListingOptions(true).map((option) => option.value)).toEqual(['Subscribed', 'Local', 'All']);
	});

	it('disables Subscribed for logged-out users without hiding the other listings', () => {
		const options = MainFeedListingOptions(false);
		expect(options.find((option) => option.value === 'Subscribed')?.disabled).toBe(true);
		expect(options.find((option) => option.value === 'Local')?.disabled).toBeUndefined();
		expect(options.find((option) => option.value === 'All')?.disabled).toBeUndefined();
	});
});
