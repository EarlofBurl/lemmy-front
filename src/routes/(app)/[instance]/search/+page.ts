import type { PageLoad } from './$types';
import { get } from 'svelte/store';
import { profile } from '$lib/profiles/profiles';
import { ensureSoftwareProfile } from '$lib/piefed/software';
import { error } from '@sveltejs/kit';
import type { InstanceSoftwareProfile } from '$lib/piefed/types';

export const load = (async ({ url }) => {
	const { client, settings, instance } = get(profile);

	let software: InstanceSoftwareProfile;
	try {
		software = (await ensureSoftwareProfile(instance)).profile;
	} catch (cause) {
		throw error(503, {
			message: cause instanceof Error ? cause.message : 'Could not identify the instance software.'
		});
	}

	// PieFed has no combined "All" search — fall back to Posts (explicit or default).
	const isPiefed = software.software === 'piefed';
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
