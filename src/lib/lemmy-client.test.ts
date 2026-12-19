import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	ensureSoftwareProfile: vi.fn(),
	createPiefedLemmyHttp: vi.fn(),
	piefedGetSite: vi.fn(),
	lemmyGetSite: vi.fn(),
	lemmyConstructor: vi.fn(),
	profileRead: vi.fn()
}));

vi.mock('./piefed/software', async (importOriginal) => {
	const actual = await importOriginal<typeof import('./piefed/software')>();
	return { ...actual, ensureSoftwareProfile: mocks.ensureSoftwareProfile };
});

vi.mock('./piefed/lemmy-adapter', () => ({
	createPiefedLemmyHttp: mocks.createPiefedLemmyHttp
}));

vi.mock('lemmy-js-client', () => ({
	LemmyHttp: class {
		constructor(...args: unknown[]) {
			mocks.lemmyConstructor(...args);
		}

		getSite(...args: unknown[]) {
			return mocks.lemmyGetSite(...args);
		}
	}
}));

vi.mock('./profiles/profiles', () => ({
	profile: {
		subscribe: (run: (value: unknown) => void) => {
			mocks.profileRead();
			run({ jwt: 'profile-token' });
			return () => undefined;
		}
	}
}));

vi.mock('sheodox-ui', () => ({ createAutoExpireToast: vi.fn() }));

import { createLemmyClient, UnsupportedApiError } from './lemmy-client';

const piefedProfile = {
	software: 'piefed',
	api: 'piefed-alpha',
	version: '1.9.8',
	detectedAt: 1
};
const lemmyProfile = {
	software: 'lemmy',
	api: 'lemmy-v3',
	version: '0.19.8',
	detectedAt: 1
};

describe('createLemmyClient lazy software selection', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	beforeEach(() => {
		vi.clearAllMocks();
		mocks.ensureSoftwareProfile.mockResolvedValue({ profile: piefedProfile, clientChanged: false });
		mocks.createPiefedLemmyHttp.mockReturnValue({ getSite: mocks.piefedGetSite });
		mocks.piefedGetSite.mockResolvedValue({ source: 'piefed' });
		mocks.lemmyGetSite.mockResolvedValue({ source: 'lemmy' });
	});

	it('defers detection and shares one bundle across concurrent client and fetch calls', async () => {
		let resolveDetection!: (value: unknown) => void;
		mocks.ensureSoftwareProfile.mockReturnValue(
			new Promise((resolve) => {
				resolveDetection = resolve;
			})
		);
		const fetchMock = vi.fn().mockResolvedValue({ ok: true });
		vi.stubGlobal('fetch', fetchMock);

		const bundle = createLemmyClient('https://piefed.example', { useProfile: false });
		expect(mocks.ensureSoftwareProfile).not.toHaveBeenCalled();
		expect(mocks.profileRead).not.toHaveBeenCalled();

		const first = bundle.client.getSite();
		const second = bundle.client.getSite();
		const fetched = bundle.fetchFunction('https://piefed.example/api/alpha/site');

		expect(mocks.ensureSoftwareProfile).toHaveBeenCalledTimes(1);
		expect(mocks.createPiefedLemmyHttp).not.toHaveBeenCalled();
		expect(fetchMock).not.toHaveBeenCalled();

		resolveDetection({ profile: piefedProfile, clientChanged: false });
		await expect(first).resolves.toEqual({ source: 'piefed' });
		await expect(second).resolves.toEqual({ source: 'piefed' });
		await expect(fetched).resolves.toEqual({ ok: true });

		expect(mocks.createPiefedLemmyHttp).toHaveBeenCalledTimes(1);
		expect(mocks.piefedGetSite).toHaveBeenCalledTimes(2);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('selects the regular LemmyHttp only after a Lemmy detection', async () => {
		mocks.ensureSoftwareProfile.mockResolvedValue({ profile: lemmyProfile, clientChanged: false });
		const { client } = createLemmyClient('https://lemmy.example', { useProfile: false });

		await expect(client.getSite()).resolves.toEqual({ source: 'lemmy' });
		expect(mocks.lemmyConstructor).toHaveBeenCalledTimes(1);
		expect(mocks.lemmyGetSite).toHaveBeenCalledTimes(1);
		expect(mocks.createPiefedLemmyHttp).not.toHaveBeenCalled();
	});

	it('rejects detected Lemmy v4 without constructing a v3 client', async () => {
		mocks.ensureSoftwareProfile.mockResolvedValue({
			profile: { ...lemmyProfile, api: 'lemmy-v4', version: '1.0.0' },
			clientChanged: false
		});
		const { client } = createLemmyClient('https://lemmy.example', { useProfile: false });

		await expect(client.getSite()).rejects.toBeInstanceOf(UnsupportedApiError);
		expect(mocks.lemmyConstructor).not.toHaveBeenCalled();
		expect(mocks.createPiefedLemmyHttp).not.toHaveBeenCalled();
	});

	it('retries detection after a failed initialization', async () => {
		mocks.ensureSoftwareProfile
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValueOnce({ profile: piefedProfile, clientChanged: false });
		const { client } = createLemmyClient('https://piefed.example', { useProfile: false });

		await expect(client.getSite()).rejects.toThrow('offline');
		await expect(client.getSite()).resolves.toEqual({ source: 'piefed' });
		expect(mocks.ensureSoftwareProfile).toHaveBeenCalledTimes(2);
		expect(mocks.createPiefedLemmyHttp).toHaveBeenCalledTimes(1);
	});
});
