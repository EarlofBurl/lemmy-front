import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function lemmyResponse() {
	return {
		ok: true,
		json: async () => [{ baseurl: 'https://lemmy.world', name: 'Lemmy.World', usage: { users: { total: 1000 } } }]
	};
}

function piefedResponse() {
	return {
		ok: true,
		json: async () => ({ result: [{ domain: 'piefed.world', name: 'PieFed.World', mau: 400 }] })
	};
}

describe('instance suggestion fetching', () => {
	beforeEach(() => {
		vi.resetModules();
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('uses a timeout signal and session-caches complete results', async () => {
		const fetchMock = vi.fn((input: URL | RequestInfo, _init?: RequestInit) => {
			void _init;
			return Promise.resolve(String(input).includes('lemmyverse') ? lemmyResponse() : piefedResponse());
		});
		vi.stubGlobal('fetch', fetchMock);
		const { getInstanceSuggestions } = await import('./instance-suggestions');

		const first = await getInstanceSuggestions();
		const second = await getInstanceSuggestions();

		expect(first).toHaveLength(2);
		expect(second).toEqual(first);
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
		expect(fetchMock.mock.calls[1][1]?.signal).toBeInstanceOf(AbortSignal);
	});

	it('retries a partially failed directory after its retry window', async () => {
		let piefedFails = true;
		const fetchMock = vi.fn((input: URL | RequestInfo, _init?: RequestInit) => {
			void _init;
			if (String(input).includes('instance_chooser_search')) {
				return piefedFails ? Promise.reject(new Error('offline')) : Promise.resolve(piefedResponse());
			}
			return Promise.resolve(lemmyResponse());
		});
		vi.stubGlobal('fetch', fetchMock);
		const { getInstanceSuggestions } = await import('./instance-suggestions');

		const partial = await getInstanceSuggestions();
		expect(partial.map((instance) => instance.software)).toEqual(['lemmy']);
		await getInstanceSuggestions();
		expect(fetchMock).toHaveBeenCalledTimes(2);

		piefedFails = false;
		vi.setSystemTime(Date.now() + 60_001);
		const recovered = await getInstanceSuggestions();

		expect(fetchMock).toHaveBeenCalledTimes(4);
		expect(recovered.map((instance) => instance.software)).toEqual(['lemmy', 'piefed']);
	});
});
