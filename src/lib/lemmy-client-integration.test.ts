import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ ensureSoftwareProfile: vi.fn() }));

vi.mock('./piefed/software', async (importOriginal) => {
	const actual = await importOriginal<typeof import('./piefed/software')>();
	return { ...actual, ensureSoftwareProfile: mocks.ensureSoftwareProfile };
});

import { createLemmyClient } from './lemmy-client';

beforeEach(() => {
	vi.clearAllMocks();
	mocks.ensureSoftwareProfile.mockResolvedValue({
		profile: { software: 'piefed', api: 'piefed-alpha', version: '1.9.8', detectedAt: 1 },
		clientChanged: false
	});
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('PieFed client-method authentication', () => {
	it('keeps creation-time auth through the real adapter and leaves anonymous clients anonymous', async () => {
		const fetchMock = vi.fn().mockImplementation(() =>
			Promise.resolve(
				new Response(JSON.stringify({ success: true }), {
					status: 200,
					headers: { 'Content-Type': 'application/json' }
				})
			)
		);
		vi.stubGlobal('fetch', fetchMock);
		const options = { jwt: 'token-a' };
		const authenticated = createLemmyClient('https://piefed.example', options);
		const anonymous = createLemmyClient('https://piefed.example');

		options.jwt = 'token-b';
		await authenticated.client.markPostAsRead({ post_ids: [1, 2], read: true });
		await anonymous.client.markPostAsRead({ post_ids: [3], read: true });

		expect(fetchMock).toHaveBeenCalledTimes(2);
		const [authenticatedUrl, authenticatedInit] = fetchMock.mock.calls[0] as [RequestInfo, RequestInit];
		expect(String(authenticatedUrl)).toContain('/post/mark_as_read');
		expect(authenticatedInit.headers).toMatchObject({ Authorization: 'Bearer token-a' });
		expect(JSON.parse(String(authenticatedInit.body))).toEqual({ post_ids: [1, 2], read: true });

		const [, anonymousInit] = fetchMock.mock.calls[1] as [RequestInfo, RequestInit];
		expect(anonymousInit.headers).not.toHaveProperty('Authorization');
		expect(JSON.parse(String(anonymousInit.body))).toEqual({ post_ids: [3], read: true });
	});
});
