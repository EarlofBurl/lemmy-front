import type { PageLoad } from './$types';
import { get } from 'svelte/store';
import { profile } from '$lib/profiles/profiles';
import { getSoftware } from '$lib/piefed/software';

export const load = (async ({ url, params }) => {
	const { client, settings } = get(profile);

	// PieFed has no combined "All" search — fall back to Posts (explicit or default).
	const isPiefed = getSoftware(params.instance) === 'piefed';
	const requestedType = url.searchParams.get('type') || 'All';

	const searchArgs = {
		q: url.searchParams.get('q') ?? '',
		page: url.searchParams.get('page') || 1,
		sort: url.searchParams.get('sort') || 'TopAll',
		type: isPiefed && requestedType === 'All' ? 'Posts' : requestedType,
		listing: url.searchParams.get('listing') || settings.default_listing_type,
		community: url.searchParams.get('community'),
		creator: url.searchParams.get('creator')
	};

	return {
		query: searchArgs,
		communityView: searchArgs.community
			? client
					.getCommunity({
						name: searchArgs.community
					})
					.then(({ community_view }) => community_view)
			: null,
		personView: searchArgs.creator
			? client
					.getPersonDetails({
						person_id: Number(searchArgs.creator)
					})
					.then(({ person_view }) => person_view)
			: null
	};
}) satisfies PageLoad;
