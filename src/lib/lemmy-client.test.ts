import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	ensureSoftwareProfile: vi.fn(),
	createPiefedLemmyHttp: vi.fn(),
	piefedGetSite: vi.fn(),
	lemmyGetSite: vi.fn(),
	lemmyConstructor: vi.fn()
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

describe('createLemmyClient lazy software selection', () => {
	it('defers detection and shares one bundle across concurrent client and fetch calls', async () => {
		let resolveDetection!: (value: unknown) => void;
		mocks.ensureSoftwareProfile.mockReturnValue(
			new Promise((resolve) => {
				resolveDetection = resolve;
			})
		);
		const fetchMock = vi.fn().mockResolvedValue({ ok: true });
		vi.stubGlobal('fetch', fetchMock);

		const bundle = createLemmyClient('https://piefed.example');
		expect(mocks.ensureSoftwareProfile).not.toHaveBeenCalled();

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
		const { client } = createLemmyClient('https://lemmy.example');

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
		const { client } = createLemmyClient('https://lemmy.example');

		await expect(client.getSite()).rejects.toBeInstanceOf(UnsupportedApiError);
		expect(mocks.lemmyConstructor).not.toHaveBeenCalled();
		expect(mocks.createPiefedLemmyHttp).not.toHaveBeenCalled();
	});

	it('retries detection after a failed initialization', async () => {
		mocks.ensureSoftwareProfile
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValueOnce({ profile: piefedProfile, clientChanged: false });
		const { client } = createLemmyClient('https://piefed.example');

		await expect(client.getSite()).rejects.toThrow('offline');
		await expect(client.getSite()).resolves.toEqual({ source: 'piefed' });
		expect(mocks.ensureSoftwareProfile).toHaveBeenCalledTimes(2);
		expect(mocks.createPiefedLemmyHttp).toHaveBeenCalledTimes(1);
	});
});

describe('explicit client authentication', () => {
	it('captures the Lemmy JWT at creation and applies it to URL, headers and body', async () => {
		mocks.ensureSoftwareProfile.mockResolvedValue({ profile: lemmyProfile, clientChanged: false });
		const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response('{}', { status: 200 })));
		vi.stubGlobal('fetch', fetchMock);
		const options = { jwt: 'token-a' };
		const bundle = createLemmyClient('https://lemmy.example', options);

		// Later option mutations or active-account changes must not rebind the client.
		options.jwt = 'token-b';
		await bundle.fetchFunction('https://lemmy.example/api/v3/post/list', {
			body: JSON.stringify({ hello: 'world' })
		});

		const [input, init] = fetchMock.mock.calls[0] as [RequestInfo, RequestInit];
		expect(String(input)).toContain('auth=token-a');
		expect(String(input)).not.toContain('token-b');
		expect(init.headers).toMatchObject({ Authorization: 'Bearer token-a' });
		expect(JSON.parse(String(init.body))).toEqual({ hello: 'world', auth: 'token-a' });
	});

	it('keeps a client without an explicit JWT anonymous', async () => {
		mocks.ensureSoftwareProfile.mockResolvedValue({ profile: lemmyProfile, clientChanged: false });
		const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response('{}', { status: 200 })));
		vi.stubGlobal('fetch', fetchMock);
		const authenticated = createLemmyClient('https://lemmy.example', { jwt: 'token-a' });
		const anonymous = createLemmyClient('https://lemmy.example');

		await authenticated.fetchFunction('https://lemmy.example/api/v3/site');
		await anonymous.fetchFunction('https://lemmy.example/api/v3/site', {
			headers: { 'X-Anonymous': '1' },
			body: JSON.stringify({ hello: 'world' })
		});

		const [input, init] = fetchMock.mock.calls[1] as [RequestInfo, RequestInit];
		expect(String(input)).not.toContain('auth=');
		expect(init.headers).toEqual({ 'X-Anonymous': '1' });
		expect(JSON.parse(String(init.body))).toEqual({ hello: 'world' });
	});

	it('passes PieFed a fixed JWT getter and uses it for every fetch', async () => {
		const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response('{}', { status: 200 })));
		vi.stubGlobal('fetch', fetchMock);
		const onExpire = vi.fn();
		const options = { jwt: 'token-a', onExpire };
		const bundle = createLemmyClient('https://piefed.example', options);

		options.jwt = 'token-b';
		await bundle.fetchFunction('https://piefed.example/api/alpha/site');
		await bundle.fetchFunction('https://piefed.example/api/alpha/site');

		const getJwt = mocks.createPiefedLemmyHttp.mock.calls[0][1] as () => string | undefined;
		expect(getJwt()).toBe('token-a');
		expect(mocks.createPiefedLemmyHttp.mock.calls[0][2]).toBe(onExpire);
		for (const call of fetchMock.mock.calls) {
			const init = call[1] as RequestInit;
			expect(init.headers).toMatchObject({ Authorization: 'Bearer token-a' });
		}
	});
});
