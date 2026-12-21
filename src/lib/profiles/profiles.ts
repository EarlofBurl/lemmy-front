import { get, writable, type Writable } from 'svelte/store';
import type { LemmyHttp, ListingType, LocalUser, Person, SortType } from 'lemmy-js-client';
import { localStorageBackedStore, localStorageGet, localStorageSet } from '$lib/utils';
import { createLemmyClient } from '$lib/lemmy-client';
import { getInstanceFromRoute } from './profile-utils';
import { migrate } from './migrate';
import { goto } from '$app/navigation';
import { config } from '$lib/config';
import { getSoftwareProfile } from '$lib/piefed/software';

migrate.toProfiles();

const lsKeys = {
	defaultInstance: 'profiles-default-instance',
	profiles: 'profiles-list',
	instanceActive: (instance: string) => `profiles-instance-active-${instance}`,
	instanceDefault: (instance: string) => `profiles-instance-default-${instance}`
};

export interface Profile {
	// some generated ID to uniquely identify this instance/user pairing
	id: string;
	instance: string;
	username?: string;
	avatar?: string;
	jwt?: string;
	settings: {
		default_listing_type: ListingType;
		default_sort_type: SortType;
		show_avatars: boolean;
		show_scores: boolean;
		show_read_posts: boolean;
	};
}

export interface ProfileAPI {
	setDefault: (id: string) => void;
}

export function generateProfileID(instance: string, person?: { name: string }) {
	return `profile:${person?.name ?? ''}@${instance}`;
}

export const profiles = writable(localStorageGet<Profile[]>(lsKeys.profiles, []));

profiles.subscribe((val) => {
	localStorageSet(lsKeys.profiles, val);
});

// if you're forced to use just one instance set that as the default but ignore the localStorage pinning
export const defaultInstance = config.forcedInstance
	? writable(config.forcedInstance)
	: localStorageBackedStore<string>(lsKeys.defaultInstance, getDefaultInstance(), { setAlways: true });
export const instance = writable(getRouteInstance());

// set the instance and go to it, used when selecting a profile on the login screen so the account
// switcher knows what instance you're on!
export async function gotoInstance(inst: string) {
	instance.set(inst);
	await goto(`/${inst}`);
}

export async function handleExpiredProfile(profileId?: string, jwt?: string) {
	const currentProfile = get(profile);
	const expiredId = profileId ?? currentProfile.id;
	// A client can outlive the account or login that created it. Its late expiry
	// must not log out a different account or a freshly rotated credential.
	if (expiredId !== currentProfile.id || (jwt !== undefined && jwt !== currentProfile.jwt)) {
		return;
	}

	// redirect to the login page, they tried doing something
	// that required auth with an invalid session.
	// using a full page redirect to clear everything out
	// as I saw it continue trying to load a ton of stuff in the
	// feed after redirecting away without this.
	location.href = `/instance?expired=${expiredId}`;
}

export function getFallbackProfile(): Profile {
	const inst = get(instance);
	return {
		instance: inst,
		// Keep the ephemeral fallback outside generateProfileID's profile:<username>@
		// namespace so it cannot collide with stored guests or a real user named guest.
		id: `fallback-guest@${inst}`,
		settings: {
			show_scores: true,
			show_avatars: true,
			show_read_posts: true,
			default_listing_type: 'Local' as const,
			default_sort_type: 'Hot' as const
		}
	};
}

function findInstanceProfile(inst: string, id: string | null, fallbackProfile: Profile): Profile | null {
	if (id === null) {
		return null;
	}

	const storedProfile = get(profiles).find((profile) => profile.id === id && profile.instance === inst);
	if (storedProfile) {
		return storedProfile;
	}

	return id === fallbackProfile.id ? fallbackProfile : null;
}

export function getDefaultProfile(): Profile {
	const inst = get(instance),
		fallbackProfile = getFallbackProfile(),
		defaultId = inst
			? localStorageGet<string | null>(lsKeys.instanceDefault(inst), null)
			: localStorageGet<string | null>(lsKeys.instanceDefault(get(defaultInstance)), null);

	return findInstanceProfile(inst, defaultId, fallbackProfile) ?? fallbackProfile;
}

function getActiveProfile(): Profile {
	const inst = get(instance),
		fallbackProfile = getFallbackProfile(),
		activeId = inst ? localStorageGet<string | null>(lsKeys.instanceActive(inst), null) : null;

	return findInstanceProfile(inst, activeId, fallbackProfile) ?? getDefaultProfile();
}

const initialProfile = getActiveProfile();
export const profile = writable(profileToStoreValue(initialProfile));

// if the current profile is removed, we need to re-init with a new default profile
export function switchToInstanceDefaultProfile() {
	setProfile(getDefaultProfile());
}

function getRouteInstance() {
	if (typeof location === 'undefined') {
		return get(defaultInstance);
	}

	return getInstanceFromRoute(location.pathname) ?? get(defaultInstance);
}

export const instanceDefaultProfileId = writable(getDefaultProfile().id);
instance.subscribe(() => {
	instanceDefaultProfileId.set(getDefaultProfile().id);
});
instanceDefaultProfileId.subscribe((val) => {
	localStorageSet(lsKeys.instanceDefault(get(instance)), val);
});

export type ProfileContextStore = Writable<
	Profile & {
		client: LemmyHttp;
	}
>;

export function getDefaultInstance() {
	const routeInstance =
			config.forcedInstance || getInstanceFromRoute(typeof location === 'undefined' ? '' : location.pathname),
		instance = routeInstance ?? config.defaultInstance ?? 'lemmy.world';

	return instance;
}

function profileToStoreValue(profile: Profile) {
	const profileId = profile.id;
	const jwt = profile.jwt;
	const { client, fetchFunction } = createLemmyClient(`https://${profile.instance}`, {
		jwt,
		onExpire: () => handleExpiredProfile(profileId, jwt)
	});

	return {
		...profile,
		client,
		fetchFunction,
		loggedIn: !!profile.jwt
	};
}

export function setProfile(p: Profile) {
	// Restore the selected account on reload without changing the separate default-account choice.
	localStorageSet(lsKeys.instanceActive(p.instance), p.id);
	profile.set(profileToStoreValue(p));
}

/** Login-page selection changes the default instance and active account, not the per-instance default. */
export async function selectProfile(p: Profile): Promise<void> {
	defaultInstance.set(p.instance);
	setProfile(p);
	await gotoInstance(p.instance);
}

function getSettingsFromLocalUser(user?: Partial<LocalUser>) {
	return {
		show_avatars: user?.show_avatars ?? true,
		show_scores: user?.show_scores ?? true,
		show_read_posts: user?.show_read_posts ?? true,
		default_sort_type: user?.default_sort_type ?? 'Hot',
		default_listing_type: user?.default_listing_type ?? 'All'
	};
}

export function addProfile(instance: string, person?: Person, jwt?: string, user?: Partial<LocalUser>) {
	const profileId = generateProfileID(instance, person);
	let isFirstForInstance = false,
		isOnlyProfile = false;

	profiles.update((profiles) => {
		isFirstForInstance = !profiles.some((p) => p.instance === instance);
		isOnlyProfile = !profiles.length;

		const newProfile: Profile = {
				instance,
				id: profileId,
				username: person?.name,
				avatar: person?.avatar,
				jwt,
				settings: getSettingsFromLocalUser(user)
			},
			existingIndex = profiles.findIndex((profile) => profile.id === newProfile.id);

		if (getSoftwareProfile(instance).api === 'piefed-alpha' && existingIndex !== -1) {
			// Hide-read is a local feed-only choice on PieFed. Re-authenticating
			// must not reset it from the intentionally untouched server flag.
			newProfile.settings.show_read_posts = profiles[existingIndex].settings.show_read_posts;
		}

		if (existingIndex === -1) {
			profiles.push(newProfile);
		} else {
			profiles[existingIndex] = newProfile;
		}

		localStorageSet(lsKeys.profiles, profiles);

		setProfile(newProfile);
		return profiles;
	});

	if (isFirstForInstance) {
		localStorageSet(lsKeys.instanceDefault(instance), profileId);
	}

	if (isOnlyProfile) {
		defaultInstance.set(instance);
	}
}

export function updateProfileSettings(id: string, user: Partial<LocalUser>) {
	profiles.update((profiles) => {
		const settings = getSettingsFromLocalUser(user);

		if (get(profile).id === id) {
			profile.update((p) => {
				return { ...p, settings };
			});
		}

		return profiles.map((p) => {
			return p.id !== id
				? p
				: {
						...p,
						settings
				  };
		});
	});
}

export function logoutProfile(id: string) {
	const removedProfile = get(profiles).find((profile) => profile.id === id);
	profiles.update((profiles) => {
		return profiles.filter((p) => p.id !== id);
	});

	if (
		removedProfile &&
		localStorageGet<string | null>(lsKeys.instanceActive(removedProfile.instance), null) === id &&
		typeof localStorage !== 'undefined'
	) {
		localStorage.removeItem(lsKeys.instanceActive(removedProfile.instance));
	}
}

/** Remove an account and immediately replace it when current; returns whether the caller should revalidate. */
export function removeProfile(id: string): boolean {
	const removedCurrent = get(profiles).some((profile) => profile.id === id) && get(profile).id === id;
	logoutProfile(id);
	if (removedCurrent) {
		switchToInstanceDefaultProfile();
	}
	return removedCurrent;
}
