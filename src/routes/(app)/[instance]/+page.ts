import { get } from 'svelte/store';
import { redirect } from '@sveltejs/kit';
import { profile } from '$lib/profiles/profiles';
import type { PageLoad } from './$types';

export const load = (async ({ url }) => {
	// The main feed is posts-only. Canonicalize old Type URLs instead of
	// letting a bookmark silently load comments without a visible Type filter.
	if (url.searchParams.has('type')) {
		const normalized = new URL(url.toString());
		normalized.searchParams.delete('type');
		throw redirect(303, normalized.pathname + normalized.search);
	}

	const currentProfile = get(profile);
	const { settings } = currentProfile;
	return {
		profileId: currentProfile.id,
		query: {
			sort: url.searchParams.get('sort') ?? settings.default_sort_type,
			listing: url.searchParams.get('listing') ?? settings.default_listing_type,
			type: 'Posts'
		},
		pageBaseUrl: url.pathname + url.search
	};
}) satisfies PageLoad;
