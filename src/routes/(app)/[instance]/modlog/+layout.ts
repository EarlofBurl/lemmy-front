import { profile } from '$lib/profiles/profiles';
import { ensureSoftwareProfile, profileHasCapability } from '$lib/piefed/software';
import type { InstanceSoftwareProfile } from '$lib/piefed/types';
import { error } from '@sveltejs/kit';
import { get } from 'svelte/store';
import type { LayoutLoad } from './$types';
import type { GetCommunityResponse } from 'lemmy-js-client';
import { nameAtInstance } from '$lib/nav-utils';

export const load = (async ({ url }) => {
	const { client, instance } = get(profile);
	let software: InstanceSoftwareProfile;
	try {
		software = (await ensureSoftwareProfile(instance)).profile;
	} catch (cause) {
		throw error(503, {
			message: cause instanceof Error ? cause.message : 'Could not identify the instance software.'
		});
	}
	if (!profileHasCapability(software, 'getModlog')) {
		throw error(501, { message: 'The modlog is not supported on this instance yet.' });
	}
	const communityId = url.searchParams.get('community');

	let cv: GetCommunityResponse | null = null;

	if (communityId) {
		cv = await client.getCommunity({
			id: +communityId
		});
	}

	return {
		communityName: cv ? nameAtInstance(cv.community_view.community) : null,
		communityView: cv?.community_view,
		communityModerators: cv?.moderators.map((m) => m.moderator)
	};
}) satisfies LayoutLoad;
