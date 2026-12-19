import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDetectionCache, detectInstanceSoftware } from './detect';

const alphaSite = {
	site: { name: 'PieFed', actor_id: 'https://piefed.example' },
	version: '1.9.8',
	admins: []
};
const lemmySite = {
	site_view: { site: { name: 'Lemmy' } },
	version: '0.19.8'
};

function json(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
}

function mockProbes(handlers: Record<string, () => Promise<Response> | Response>) {
	const fetchMock = vi.fn((input: URL | RequestInfo) => {
		const url = String(input);
		const path = new URL(url).pathname;
		const handler = handlers[path];
		return handler ? Promise.resolve(handler()) : Promise.resolve(json({}, 404));
	});
	vi.stubGlobal('fetch', fetchMock);
	return fetchMock;
}

describe('detectInstanceSoftware', () => {
	beforeEach(() => {
		clearDetectionCache();
	});
	afterEach(() => {
		clearDetectionCache();
		vi.unstubAllGlobals();
	});

	it('prefers a validated PieFed alpha site over its v3 compatibility route', async () => {
		mockProbes({
			'/api/alpha/site': () => json(alphaSite),
			'/api/v3/site': () => json(lemmySite)
		});
		await expect(detectInstanceSoftware('https://piefed.example/')).resolves.toMatchObject({
			software: 'piefed',
			api: 'piefed-alpha',
			version: '1.9.8'
		});
	});

	it('detects Lemmy v3 only when alpha is clearly absent', async () => {
		const fetchMock = mockProbes({ '/api/v3/site': () => json(lemmySite) });
		await expect(detectInstanceSoftware('https://lemmy.example')).resolves.toMatchObject({
			software: 'lemmy',
			api: 'lemmy-v3',
			version: '0.19.8'
		});
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it('does not accept an HTML success page as PieFed', async () => {
		mockProbes({
			'/api/alpha/site': () => new Response('<html></html>', { status: 200 }),
			'/api/v3/site': () => json(lemmySite)
		});
		await expect(detectInstanceSoftware('https://lemmy.example')).resolves.toMatchObject({ api: 'lemmy-v3' });
	});

	it('detects but does not enable a v4-only Lemmy instance', async () => {
		mockProbes({
			'/api/v4/site': () => json({ ...lemmySite, version: '1.0.0-beta' })
		});
		await expect(detectInstanceSoftware('https://v4.example')).resolves.toMatchObject({
			software: 'lemmy',
			api: 'lemmy-v4',
			version: '1.0.0-beta'
		});
	});

	it('uses a validated v3 fallback with a visible warning when alpha is ambiguous', async () => {
		mockProbes({
			'/api/alpha/site': () => json({ error: 'broken' }, 500),
			'/api/v3/site': () => json(lemmySite)
		});
		await expect(detectInstanceSoftware('https://ambiguous.example')).resolves.toMatchObject({
			software: 'lemmy',
			api: 'lemmy-v3',
			warning: expect.stringContaining('inconclusive')
		});
	});

	it('caches successful detections and supports forced revalidation', async () => {
		const fetchMock = mockProbes({ '/api/alpha/site': () => json(alphaSite) });
		await detectInstanceSoftware('https://piefed.example');
		await detectInstanceSoftware('https://piefed.example');
		expect(fetchMock).toHaveBeenCalledTimes(2);
		await detectInstanceSoftware('https://piefed.example', { force: true });
		expect(fetchMock).toHaveBeenCalledTimes(4);
	});

	it('rejects when no validated site endpoint is reachable', async () => {
		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
		await expect(detectInstanceSoftware('https://offline.example')).rejects.toThrow('Could not identify');
	});
});
