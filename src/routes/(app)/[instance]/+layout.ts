import { error, redirect } from '@sveltejs/kit';
import type { LayoutLoad } from './$types';
import { get } from 'svelte/store';
import { profile, setProfile, updateProfileSettings } from '$lib/profiles/profiles';
import { ensureSoftwareProfile } from '$lib/piefed/software';
import { showReadPostsForProfile } from '$lib/feeds/posts/read-filter';

export const load = (async () => {
	const initial = get(profile);
	if (!initial.instance) {
		throw redirect(303, '/instance');
	}

	let detection: Awaited<ReturnType<typeof ensureSoftwareProfile>>;
	try {
		// Existing profiles may have no cache on a new device. Populate the
		// reactive profile for capability UI; lazy API calls share this detection.
		detection = await ensureSoftwareProfile(initial.instance);
	} catch (cause) {
		throw error(503, {
			message: cause instanceof Error ? cause.message : 'Could not identify the instance software.'
		});
	}

	if (detection.profile.api === 'lemmy-v4') {
		throw error(501, {
			message: `Lemmy v4${
				detection.profile.version ? ` (${detection.profile.version})` : ''
			} was detected, but Fedi-Front does not support it yet. Use a Lemmy v3 or PieFed Alpha instance for this preview.`
		});
	}
	if (detection.clientChanged) {
		// Recreate the client for the *current* account. Never switch to the
		// instance's default profile just because detection changed.
		setProfile({ ...get(profile) });
	}

	const currentProfile = get(profile);
	const { client, jwt, id } = currentProfile;
	const site = await client.getSite();

	const localUser = site.my_user?.local_user_view.local_user;
	if (localUser) {
		// PieFed hide-read is a local feed-only override (see feed-query.ts).
		// Do not overwrite it with the server-wide flag on every site refresh.
		updateProfileSettings(id, {
			...localUser,
			show_read_posts: showReadPostsForProfile(
				detection.profile.api,
				currentProfile.settings.show_read_posts,
				localUser.show_read_posts
			)
		});
	}

	if (!localUser && jwt) {
		// redirect to the login page, they tried doing something
		// that required auth with an invalid session.
		// using a full page redirect to clear everything out
		// as I saw it continue trying to load a ton of stuff in the
		// feed after redirecting away without this.
		throw redirect(303, `/instance?expired=${id}`);
	}

	return {
		loggedIn: !!jwt,
		site,
		software: detection.profile,
		profileId: currentProfile.id
	};
}) satisfies LayoutLoad;
