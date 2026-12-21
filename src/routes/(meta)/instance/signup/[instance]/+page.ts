import { config } from '$lib/config';
import { createLemmyClient } from '$lib/lemmy-client';
import { ensureSoftwareProfile, profileHasCapability } from '$lib/piefed/software';
import { error, redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load = (async ({ params }) => {
	const instance = config.forcedInstance || params.instance,
		instanceUrl = 'https://' + instance;

	if (config.forcedInstance && params.instance !== config.forcedInstance) {
		throw redirect(303, `/instance/signup/${config.forcedInstance}`);
	}

	let detection: Awaited<ReturnType<typeof ensureSoftwareProfile>>;
	try {
		detection = await ensureSoftwareProfile(instance);
	} catch (cause) {
		throw error(503, {
			message: cause instanceof Error ? cause.message : 'Could not identify the instance software.'
		});
	}
	if (detection.profile.api === 'lemmy-v4') {
		throw error(501, { message: 'Lemmy v4 is detected, but not supported by Fedi-Front yet.' });
	}
	if (!profileHasCapability(detection.profile, 'register')) {
		throw error(501, { message: 'Account registration is not supported on this instance yet.' });
	}

	// Registration must never inherit the currently active profile's credentials.
	const client = createLemmyClient(instanceUrl).client;
	return {
		siteMeta: client.getSite(),
		client,
		instanceUrl,
		instance: params.instance
	};
}) satisfies PageLoad;
