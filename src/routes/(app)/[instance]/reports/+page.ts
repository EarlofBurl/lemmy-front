import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { get } from 'svelte/store';
import { profile } from '$lib/profiles/profiles';
import { ensureSoftwareProfile, profileHasCapability } from '$lib/piefed/software';
import type { InstanceSoftwareProfile } from '$lib/piefed/types';
import { siteUserCanModerate } from '$lib/moderation';

export const load = (async ({ url, parent }) => {
	const { instance } = get(profile);
	let software: InstanceSoftwareProfile;
	try {
		software = (await ensureSoftwareProfile(instance)).profile;
	} catch (cause) {
		throw error(503, {
			message: cause instanceof Error ? cause.message : 'Could not identify the instance software.'
		});
	}
	if (
		!profileHasCapability(software, 'listPostReports') ||
		!profileHasCapability(software, 'listCommentReports') ||
		!profileHasCapability(software, 'getReportCount')
	) {
		throw error(501, { message: 'Reports are not supported on this instance yet.' });
	}

	const { site, profileId } = await parent();
	if (get(profile).id !== profileId || !siteUserCanModerate(site)) {
		throw error(403, { message: 'Moderator or admin access required.' });
	}

	return {
		profileId,
		query: {
			state: url.searchParams.get('state') || 'Unread',
			type: url.searchParams.get('type') || 'All'
		}
	};
}) satisfies PageLoad;
