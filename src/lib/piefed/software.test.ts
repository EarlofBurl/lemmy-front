import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDetectionCache } from './detect';
import {
	capabilitiesFor,
	detectAndStoreSoftware,
	ensureSoftwareProfile,
	getSoftware,
	getSoftwareProfile,
	hasCapability,
	normalizeHost,
	profileHasCapability,
	setSoftwareProfile,
	softwareProfiles,
	SOFTWARE_CACHE_TTL_MS,
	type InstanceSoftwareProfile
} from './software';

class MemoryStorage {
	private values = new Map<string, string>();
	getItem(key: string) {
		return this.values.get(key) ?? null;
	}
	setItem(key: string, value: string) {
		this.values.set(key, value);
	}
	removeItem(key: string) {
		this.values.delete(key);
	}
	clear() {
		this.values.clear();
	}
}

const piefedProfile: InstanceSoftwareProfile = {
	software: 'piefed',
	api: 'piefed-alpha',
	version: '1.9.8',
	detectedAt: Date.now()
};

describe('instance software cache', () => {
	beforeEach(() => {
		vi.stubGlobal('localStorage', new MemoryStorage());
		softwareProfiles.set({});
		clearDetectionCache();
	});
	afterEach(() => {
		clearDetectionCache();
		vi.unstubAllGlobals();
	});

	it('normalizes protocol, case and trailing slashes to one host key', () => {
		expect(normalizeHost(' HTTPS://PieFed.Example/ ')).toBe('piefed.example');
		setSoftwareProfile('https://piefed.example/', piefedProfile);
		expect(getSoftware('PIEFED.EXAMPLE')).toBe('piefed');
		expect(getSoftwareProfile('https://piefed.example/').version).toBe('1.9.8');
		expect(get(softwareProfiles)['piefed.example']).toEqual(piefedProfile);
	});

	it('reads the original plain-string cache format', () => {
		localStorage.setItem('lemmy-front-software-piefed.example', 'piefed');
		expect(getSoftwareProfile('piefed.example')).toMatchObject({
			software: 'piefed',
			api: 'piefed-alpha',
			detectedAt: 0
		});
	});

	it('derives current capabilities instead of persisting a stale list', () => {
		expect(profileHasCapability(piefedProfile, 'followCommunity')).toBe(true);
		expect(profileHasCapability(piefedProfile, 'createPostReport')).toBe(false);
		expect(capabilitiesFor({ ...piefedProfile, software: 'lemmy', api: 'lemmy-v3' }).has('*')).toBe(true);
		expect(profileHasCapability({ ...piefedProfile, software: 'lemmy', api: 'lemmy-v4' }, 'getSite')).toBe(false);
		setSoftwareProfile('piefed.example', piefedProfile);
		expect(hasCapability('piefed.example', 'uploadImage')).toBe(true);
	});

	it('does not probe a fresh profile again', async () => {
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);
		setSoftwareProfile('piefed.example', piefedProfile);
		await expect(ensureSoftwareProfile('piefed.example')).resolves.toEqual({
			profile: piefedProfile,
			clientChanged: false
		});
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('keeps a previous working profile when revalidation fails', async () => {
		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
		setSoftwareProfile('piefed.example', {
			...piefedProfile,
			detectedAt: Date.now() - SOFTWARE_CACHE_TTL_MS - 1
		});
		await expect(ensureSoftwareProfile('piefed.example')).resolves.toMatchObject({
			profile: { software: 'piefed', api: 'piefed-alpha' },
			clientChanged: false
		});
	});

	it('stores a validated detection and reports a required client change', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn((input: URL | RequestInfo) => {
				const path = new URL(String(input)).pathname;
				if (path === '/api/alpha/site') {
					return Promise.resolve(
						new Response(
							JSON.stringify({
								site: { name: 'PieFed', actor_id: 'https://piefed.example' },
								version: '1.9.8',
								admins: []
							}),
							{ status: 200 }
						)
					);
				}
				return Promise.resolve(new Response('{}', { status: 404 }));
			})
		);
		const detected = await detectAndStoreSoftware('HTTPS://PieFed.Example/');
		expect(detected).toMatchObject({ software: 'piefed', api: 'piefed-alpha', version: '1.9.8' });
		expect(getSoftwareProfile('piefed.example')).toEqual(detected);
	});

	it('coalesces concurrent detection for the same normalized host', async () => {
		const fetchMock = vi.fn((input: URL | RequestInfo) => {
			const path = new URL(String(input)).pathname;
			if (path === '/api/alpha/site') {
				return Promise.resolve(
					new Response(
						JSON.stringify({
							site: { name: 'PieFed', actor_id: 'https://piefed.example' },
							version: '1.9.8'
						}),
						{ status: 200 }
					)
				);
			}
			return Promise.resolve(new Response('{}', { status: 404 }));
		});
		vi.stubGlobal('fetch', fetchMock);

		const [first, second] = await Promise.all([
			ensureSoftwareProfile('piefed.example'),
			ensureSoftwareProfile('https://PieFed.example/')
		]);

		expect(first.profile).toMatchObject({ software: 'piefed', api: 'piefed-alpha' });
		expect(second.profile).toEqual(first.profile);
		// One alpha probe and one v3 probe, not two complete probe sets.
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});
});
