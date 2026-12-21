import { beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import type { GetCommunityResponse } from 'lemmy-js-client';

const mocks = vi.hoisted(() => ({
	value: undefined as unknown,
	subscribers: new Set<(value: unknown) => void>()
}));

vi.mock('svelte', async (importOriginal) => {
	const actual = await importOriginal<typeof import('svelte')>();
	return { ...actual, onDestroy: vi.fn(), setContext: vi.fn() };
});
vi.mock('$lib/app-context', () => ({
	getAppContext: () => ({
		userId: {
			subscribe(run: (value: unknown) => void) {
				run(null);
				return () => undefined;
			}
		}
	})
}));
vi.mock('$lib/profiles/profiles', () => ({
	profile: {
		subscribe(run: (value: unknown) => void) {
			mocks.subscribers.add(run);
			run(mocks.value);
			return () => mocks.subscribers.delete(run);
		}
	}
}));

import { createCommunityContext } from './community-context';

interface MockClient {
	getCommunity: ReturnType<typeof vi.fn>;
}

function setProfile(id: string, client: MockClient) {
	mocks.value = { id, client };
	for (const subscriber of [...mocks.subscribers]) {
		subscriber(mocks.value);
	}
}

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason?: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

async function flushPromises() {
	await Promise.resolve();
	await Promise.resolve();
	await Promise.resolve();
	await Promise.resolve();
}

beforeEach(() => {
	vi.clearAllMocks();
	mocks.value = undefined;
	mocks.subscribers.clear();
});

describe('community context profile generations', () => {
	it('discards stale responses and preserves the newer request loading marker', async () => {
		const first = deferred<GetCommunityResponse>(),
			second = deferred<GetCommunityResponse>();
		const firstClient = { getCommunity: vi.fn().mockReturnValue(first.promise) },
			secondClient = { getCommunity: vi.fn().mockReturnValue(second.promise) };
		setProfile('A', firstClient);
		const context = createCommunityContext();

		context.getCommunity('technology');
		setProfile('B', secondClient);
		context.getCommunity('technology');
		expect(secondClient.getCommunity).toHaveBeenCalledTimes(1);

		first.resolve({ marker: 'A' } as unknown as GetCommunityResponse);
		await flushPromises();
		expect(get(context.communities).size).toBe(0);

		// The old finally must not clear B's in-flight marker for the same name.
		context.getCommunity('technology');
		expect(secondClient.getCommunity).toHaveBeenCalledTimes(1);

		const response = { marker: 'B' } as unknown as GetCommunityResponse;
		second.resolve(response);
		await flushPromises();
		expect(get(context.communities).get('technology')).toBe(response);
	});

	it('releases failed lookups so a later call can retry', async () => {
		const response = { marker: 'ok' } as unknown as GetCommunityResponse;
		const client = {
			getCommunity: vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(response)
		};
		setProfile('A', client);
		const context = createCommunityContext();

		context.getCommunity('technology');
		await flushPromises();
		context.getCommunity('technology');
		await flushPromises();

		expect(client.getCommunity).toHaveBeenCalledTimes(2);
		expect(get(context.communities).get('technology')).toBe(response);
	});
});
