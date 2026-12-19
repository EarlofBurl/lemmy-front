import { get, writable } from 'svelte/store';
import { PIEFED_SUPPORTED_METHODS } from './capabilities';
import { detectInstanceSoftware } from './detect';
import type { ApiFlavor, InstanceSoftwareProfile, Software } from './types';

export type { ApiFlavor, InstanceSoftwareProfile, Software } from './types';

// Keep the old key for compatibility with existing installations. This is an
// internal cache key, not user-facing branding.
const KEY_PREFIX = 'lemmy-front-software-';
export const SOFTWARE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const DEFAULT_PROFILE: InstanceSoftwareProfile = {
	software: 'lemmy',
	api: 'lemmy-v3',
	version: '',
	detectedAt: 0
};

/** Reactive mirror of detections completed during this session. */
export const softwareProfiles = writable<Record<string, InstanceSoftwareProfile>>({});

export function normalizeHost(instance: string): string {
	return instance
		.trim()
		.replace(/^https?:\/\//i, '')
		.replace(/\/+$/, '')
		.toLowerCase();
}

function isApiFlavor(value: unknown): value is ApiFlavor {
	return value === 'lemmy-v3' || value === 'lemmy-v4' || value === 'piefed-alpha';
}

function parseProfile(value: string | null): InstanceSoftwareProfile | null {
	if (!value) {
		return null;
	}
	// Migrate the original plain-string cache without discarding it.
	if (value === 'piefed' || value === 'lemmy') {
		return {
			software: value,
			api: value === 'piefed' ? 'piefed-alpha' : 'lemmy-v3',
			version: '',
			detectedAt: 0
		};
	}
	try {
		const parsed = JSON.parse(value) as Partial<InstanceSoftwareProfile>;
		if (
			(parsed.software !== 'lemmy' && parsed.software !== 'piefed') ||
			!isApiFlavor(parsed.api) ||
			typeof parsed.version !== 'string' ||
			typeof parsed.detectedAt !== 'number' ||
			(parsed.warning !== undefined && typeof parsed.warning !== 'string')
		) {
			return null;
		}
		return {
			software: parsed.software,
			api: parsed.api,
			version: parsed.version,
			detectedAt: parsed.detectedAt,
			warning: parsed.warning
		};
	} catch {
		return null;
	}
}

/** Synchronous read for client factories; client creation must stay sync. */
export function getSoftwareProfile(instance: string): InstanceSoftwareProfile {
	const host = normalizeHost(instance);
	const mirrored = get(softwareProfiles)[host];
	if (mirrored) {
		return mirrored;
	}
	try {
		return parseProfile(localStorage.getItem(KEY_PREFIX + host)) ?? { ...DEFAULT_PROFILE };
	} catch {
		return { ...DEFAULT_PROFILE };
	}
}

export function getSoftware(instance: string): Software {
	return getSoftwareProfile(instance).software;
}

export function setSoftwareProfile(instance: string, profile: InstanceSoftwareProfile): void {
	const host = normalizeHost(instance);
	try {
		localStorage.setItem(KEY_PREFIX + host, JSON.stringify(profile));
	} catch {
		// Storage can be unavailable; the in-memory mirror still works.
	}
	softwareProfiles.update((profiles) => ({ ...profiles, [host]: profile }));
}

/** Backwards-compatible setter for callers that only know the software name. */
export function setSoftware(instance: string, software: Software): void {
	const previous = getSoftwareProfile(instance);
	setSoftwareProfile(instance, {
		software,
		api: software === 'piefed' ? 'piefed-alpha' : previous.api === 'lemmy-v4' ? 'lemmy-v4' : 'lemmy-v3',
		version: previous.software === software ? previous.version : '',
		detectedAt: Date.now(),
		warning: previous.software === software ? previous.warning : undefined
	});
}

export function capabilitiesFor(profile: InstanceSoftwareProfile): ReadonlySet<string> {
	if (profile.api === 'lemmy-v3') {
		// The installed LemmyHttp client already exposes the full v3 surface.
		return new Set(['*']);
	}
	if (profile.api === 'piefed-alpha') {
		// Derived from current code, not persisted, so app updates take effect
		// immediately instead of waiting for a stored capability list to expire.
		return new Set<string>(PIEFED_SUPPORTED_METHODS);
	}
	// Lemmy v4 is detected and labelled, but intentionally not implemented yet.
	return new Set();
}

export function profileHasCapability(profile: InstanceSoftwareProfile, method: string): boolean {
	const capabilities = capabilitiesFor(profile);
	return capabilities.has('*') || capabilities.has(method);
}

export function hasCapability(instance: string, method: string): boolean {
	return profileHasCapability(getSoftwareProfile(instance), method);
}

/** Detect, validate and cache the full software profile of an instance. */
export async function detectAndStoreSoftware(
	instance: string,
	{ force = false }: { force?: boolean } = {}
): Promise<InstanceSoftwareProfile> {
	const host = normalizeHost(instance);
	const base = /^https?:\/\//i.test(instance.trim()) ? instance.trim() : `https://${host}`;
	const detected = await detectInstanceSoftware(base, { force });
	setSoftwareProfile(host, detected);
	return detected;
}

/**
 * Revalidate stale/unknown profiles before a route creates its API client.
 * A failed refresh keeps a previously working detection; it never replaces a
 * good profile with a silent "lemmy" fallback.
 */
interface SoftwareAssurance {
	profile: InstanceSoftwareProfile;
	clientChanged: boolean;
}

const assurancePromises = new Map<string, Promise<SoftwareAssurance>>();

export async function ensureSoftwareProfile(instance: string): Promise<SoftwareAssurance> {
	const host = normalizeHost(instance);
	const previous = getSoftwareProfile(instance);
	const fresh =
		previous.detectedAt > 0 && previous.version.length > 0 && Date.now() - previous.detectedAt < SOFTWARE_CACHE_TTL_MS;
	if (fresh) {
		return { profile: previous, clientChanged: false };
	}

	// Layout and page loads can ask for the same unknown instance at once.
	// Share one revalidation instead of forcing duplicate probe sets.
	const existing = assurancePromises.get(host);
	if (existing) {
		return existing;
	}

	const pending = (async (): Promise<SoftwareAssurance> => {
		try {
			const detected = await detectAndStoreSoftware(instance, { force: true });
			return {
				profile: detected,
				clientChanged: detected.software !== previous.software || detected.api !== previous.api
			};
		} catch (error) {
			if (previous.detectedAt > 0) {
				return { profile: previous, clientChanged: false };
			}
			throw error;
		}
	})();
	assurancePromises.set(host, pending);

	try {
		return await pending;
	} finally {
		if (assurancePromises.get(host) === pending) {
			assurancePromises.delete(host);
		}
	}
}
