import { describe, expect, it } from 'vitest';
import {
	defaultSortOptionsFor,
	defaultSortValueFor,
	effectiveInboxListing,
	inboxListingsFor,
	InboxListings,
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

describe('inbox upvote milestone opt-in', () => {
	it('hides Upvotes and normalizes its URL only while disabled', () => {
		expect(inboxListingsFor(false).map((option) => option.value)).toEqual(['All', 'Replies', 'Mentions', 'Messages']);
		expect(inboxListingsFor(true).map((option) => option.value)).toEqual([
			'All',
			'Replies',
			'Mentions',
			'Messages',
			'Upvotes'
		]);
		expect(effectiveInboxListing('Upvotes', false)).toBe('All');
		expect(effectiveInboxListing('Upvotes', true)).toBe('Upvotes');
		expect(effectiveInboxListing('Replies', false)).toBe('Replies');
	});

	it('preserves all standard listing values and labels', () => {
		expect(InboxListings).toEqual([
			{ value: 'All', label: 'All' },
			{ value: 'Replies', label: 'Replies' },
			{ value: 'Mentions', label: 'Mentions' },
			{ value: 'Messages', label: 'Messages' },
			{ value: 'Upvotes', label: 'Upvotes' }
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
