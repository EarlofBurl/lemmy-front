import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { get } from 'svelte/store';
import { profile, updateProfileSettings } from '$lib/profiles/profiles';
import { ensureSoftwareProfile, profileHasCapability } from '$lib/piefed/software';
import type { InstanceSoftwareProfile } from '$lib/piefed/types';
import { showReadPostsForProfile } from '$lib/feeds/posts/read-filter';

export const load = (async () => {
	const { client, id, instance, settings } = get(profile);
	let software: InstanceSoftwareProfile;
	try {
		software = (await ensureSoftwareProfile(instance)).profile;
	} catch (cause) {
		throw error(503, {
			message: cause instanceof Error ? cause.message : 'Could not identify the instance software.'
		});
	}
	if (!profileHasCapability(software, 'saveUserSettings')) {
		throw error(501, { message: 'Account settings are not supported on this instance yet.' });
	}

	const site = await client.getSite();

	if (!site.my_user) {
		throw error(403, "Couldn't get user settings");
	}

	const localUser = site.my_user.local_user_view.local_user;
	updateProfileSettings(id, {
		...localUser,
		// Loading the settings page must not reset the local PieFed feed-only
		// choice to the deliberately untouched server-wide flag.
		show_read_posts: showReadPostsForProfile(software.api, settings.show_read_posts, localUser.show_read_posts)
	});

	return {
		localUser,
		person: site.my_user.local_user_view.person,
		discussionLanguages: site.my_user.discussion_languages,
		languages: site.all_languages.filter((lang) => site.discussion_languages.includes(lang.id))
	};
}) satisfies PageLoad;
