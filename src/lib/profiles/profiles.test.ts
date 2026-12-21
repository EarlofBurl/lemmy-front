import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Person } from 'lemmy-js-client';
import type { Profile } from './profiles';

const mocks = vi.hoisted(() => ({
	createLemmyClient: vi.fn(),
	goto: vi.fn()
}));

vi.mock('$app/navigation', () => ({ goto: mocks.goto }));
vi.mock('$lib/config', () => ({
	config: { defaultInstance: 'lemmy.world', forcedInstance: '' }
}));
vi.mock('$lib/lemmy-client', () => ({ createLemmyClient: mocks.createLemmyClient }));
vi.mock('$lib/piefed/software', () => ({ getSoftwareProfile: () => ({ api: 'lemmy-v3' }) }));
vi.mock('./migrate', () => ({ migrate: { toProfiles: vi.fn() } }));

const profilesKey = 'profiles-list';
const activeKey = (instance: string) => `profiles-instance-active-${instance}`;
const defaultKey = (instance: string) => `profiles-instance-default-${instance}`;

function makeProfile(username: string, instance: string): Profile {
	return {
		id: `profile:${username}@${instance}`,
		instance,
		username,
		jwt: `${username}-jwt`,
		settings: {
			default_listing_type: 'All',
			default_sort_type: 'Hot',
			show_avatars: true,
			show_scores: true,
			show_read_posts: true
		}
	};
}

const main = makeProfile('main', 'lemmy.world');
const second = makeProfile('second', 'lemmy.world');
const other = makeProfile('other', 'other.example');

function mockBrowser(pathname = '/lemmy.world') {
	const values = new Map<string, string>();
	const location = { pathname, href: `https://fedi-front.test${pathname}` };

	vi.stubGlobal('localStorage', {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => values.set(key, value),
		removeItem: (key: string) => values.delete(key)
	});
	vi.stubGlobal('location', location);

	values.set(profilesKey, JSON.stringify([main, second, other]));
	values.set(defaultKey('lemmy.world'), JSON.stringify(main.id));
	values.set(defaultKey('other.example'), JSON.stringify(other.id));

	return { values, location };
}

async function loadProfiles() {
	const module = await import('./profiles');
	const { get } = await import('svelte/store');
	return { module, current: get(module.profile) };
}

beforeEach(() => {
	vi.resetModules();
	vi.clearAllMocks();
	mocks.createLemmyClient.mockImplementation(() => ({ client: {}, fetchFunction: vi.fn() }));
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.resetModules();
});

describe('active profile persistence', () => {
	it('restores the switched account after a reload without changing the instance default', async () => {
		const { values } = mockBrowser();
		let { module, current } = await loadProfiles();
		expect(current.id).toBe(main.id);

		module.setProfile(second);
		expect(values.get(activeKey('lemmy.world'))).toBe(JSON.stringify(second.id));
		expect(values.get(defaultKey('lemmy.world'))).toBe(JSON.stringify(main.id));

		vi.resetModules();
		({ module, current } = await loadProfiles());
		expect(current.id).toBe(second.id);
		expect(current.username).toBe('second');
		expect(module.getDefaultProfile().id).toBe(main.id);
	});

	it('remembers the active account independently for each instance', async () => {
		const { location } = mockBrowser();
		const firstLoad = await loadProfiles();
		firstLoad.module.setProfile(second);

		location.pathname = '/other.example';
		vi.resetModules();
		const otherLoad = await loadProfiles();
		expect(otherLoad.current.id).toBe(other.id);

		location.pathname = '/lemmy.world';
		vi.resetModules();
		const lemmyLoad = await loadProfiles();
		expect(lemmyLoad.current.id).toBe(second.id);
	});

	it('falls back to the instance default when the active ID was deleted or belongs to another instance', async () => {
		const { values } = mockBrowser();
		values.set(activeKey('lemmy.world'), JSON.stringify('profile:deleted@lemmy.world'));
		let { current } = await loadProfiles();
		expect(current.id).toBe(main.id);

		values.set(activeKey('lemmy.world'), JSON.stringify(other.id));
		vi.resetModules();
		({ current } = await loadProfiles());
		expect(current.id).toBe(main.id);
	});

	it('falls back to a guest when neither stored ID resolves to an account', async () => {
		const { values } = mockBrowser();
		values.set(activeKey('lemmy.world'), JSON.stringify('profile:deleted@lemmy.world'));
		values.set(defaultKey('lemmy.world'), JSON.stringify('profile:also-deleted@lemmy.world'));

		const { current } = await loadProfiles();
		expect(current.id).toBe('fallback-guest@lemmy.world');
		expect(current.username).toBeUndefined();
		expect(current.jwt).toBeUndefined();
	});

	it('persists a newly added account as the active account', async () => {
		mockBrowser();
		const firstLoad = await loadProfiles();
		firstLoad.module.addProfile('lemmy.world', { name: 'second' } as Person, 'second-jwt');

		vi.resetModules();
		const { current } = await loadProfiles();
		expect(current.id).toBe(second.id);
		expect(current.jwt).toBe('second-jwt');
	});

	it('preserves the settings of an existing stored guest profile', async () => {
		const { values } = mockBrowser();
		const storedGuest: Profile = {
			...main,
			id: 'profile:@lemmy.world',
			username: undefined,
			jwt: undefined
		};
		values.set(profilesKey, JSON.stringify([main, second, other, storedGuest]));
		values.set(defaultKey('lemmy.world'), JSON.stringify(storedGuest.id));

		const { current } = await loadProfiles();
		expect(current.id).toBe(storedGuest.id);
		expect(current.settings.default_listing_type).toBe('All');
	});

	it('distinguishes the fallback guest from a stored guest after a reload', async () => {
		const { values } = mockBrowser();
		const storedGuest: Profile = {
			...main,
			id: 'profile:@lemmy.world',
			username: undefined,
			jwt: undefined
		};
		values.set(profilesKey, JSON.stringify([main, second, other, storedGuest]));
		const firstLoad = await loadProfiles();
		const fallbackGuest = firstLoad.module.getFallbackProfile();
		firstLoad.module.setProfile(fallbackGuest);

		vi.resetModules();
		const fallbackLoad = await loadProfiles();
		expect(fallbackLoad.current.id).toBe('fallback-guest@lemmy.world');
		expect(fallbackLoad.current.settings.default_listing_type).toBe('Local');

		fallbackLoad.module.setProfile(storedGuest);
		vi.resetModules();
		const storedLoad = await loadProfiles();
		expect(storedLoad.current.id).toBe(storedGuest.id);
		expect(storedLoad.current.settings.default_listing_type).toBe('All');
	});

	it('never resolves the fallback guest as a real account named guest', async () => {
		const { values } = mockBrowser();
		const realGuest = makeProfile('guest', 'lemmy.world');
		values.set(profilesKey, JSON.stringify([main, second, other, realGuest]));
		values.set(defaultKey('lemmy.world'), JSON.stringify('profile:deleted@lemmy.world'));
		const firstLoad = await loadProfiles();
		firstLoad.module.setProfile(firstLoad.module.getFallbackProfile());

		vi.resetModules();
		const secondLoad = await loadProfiles();
		expect(secondLoad.current.id).toBe('fallback-guest@lemmy.world');
		expect(secondLoad.current.id).not.toBe(realGuest.id);
		expect(secondLoad.current.jwt).toBeUndefined();
		expect(secondLoad.module.getDefaultProfile().id).toBe('fallback-guest@lemmy.world');
	});

	it('clears the active key when its account is removed', async () => {
		const { values } = mockBrowser();
		const firstLoad = await loadProfiles();
		firstLoad.module.setProfile(second);
		firstLoad.module.logoutProfile(second.id);
		expect(values.has(activeKey('lemmy.world'))).toBe(false);

		vi.resetModules();
		const { current } = await loadProfiles();
		expect(current.id).toBe(main.id);
	});

	it('keeps the active account when a different account is removed', async () => {
		const { values } = mockBrowser();
		const firstLoad = await loadProfiles();
		firstLoad.module.setProfile(second);
		firstLoad.module.logoutProfile(main.id);
		expect(values.get(activeKey('lemmy.world'))).toBe(JSON.stringify(second.id));

		vi.resetModules();
		const { current } = await loadProfiles();
		expect(current.id).toBe(second.id);
	});
});

describe('profile selection and removal', () => {
	it('selecting an account changes only the default instance and active account', async () => {
		const { values } = mockBrowser();
		const { module } = await loadProfiles();
		const { get } = await import('svelte/store');
		module.defaultInstance.set('other.example');

		await module.selectProfile(second);

		expect(get(module.defaultInstance)).toBe('lemmy.world');
		expect(values.get('alexandrite-setting-profiles-default-instance-v0')).toBe(JSON.stringify('lemmy.world'));
		expect(values.get(activeKey('lemmy.world'))).toBe(JSON.stringify(second.id));
		expect(values.get(defaultKey('lemmy.world'))).toBe(JSON.stringify(main.id));
		expect(values.has('profiles-default-instance')).toBe(false);
		expect(get(module.profile).id).toBe(second.id);
		expect(mocks.goto).toHaveBeenCalledWith('/lemmy.world');
	});

	it('removing the current account immediately switches to the instance default', async () => {
		const { values } = mockBrowser();
		const { module } = await loadProfiles();
		const { get } = await import('svelte/store');
		module.setProfile(second);

		expect(module.removeProfile(second.id)).toBe(true);
		expect(get(module.profile).id).toBe(main.id);
		expect(get(module.profiles).some((profile) => profile.id === second.id)).toBe(false);
		expect(values.get(activeKey('lemmy.world'))).toBe(JSON.stringify(main.id));
	});

	it('removing another account leaves the current profile untouched', async () => {
		const { values } = mockBrowser();
		const { module } = await loadProfiles();
		const { get } = await import('svelte/store');
		module.setProfile(second);

		expect(module.removeProfile(main.id)).toBe(false);
		expect(get(module.profile).id).toBe(second.id);
		expect(values.get(activeKey('lemmy.world'))).toBe(JSON.stringify(second.id));
	});
});

describe('profile client identity', () => {
	function lastClientOptions(): { jwt?: string; onExpire: () => Promise<void> } {
		const calls = mocks.createLemmyClient.mock.calls;
		const options = calls[calls.length - 1]?.[1] as { jwt?: string; onExpire: () => Promise<void> } | undefined;
		if (!options) {
			throw new Error('Expected a profile client creation');
		}
		return options;
	}

	it('binds each client to its own instance and JWT', async () => {
		mockBrowser();
		const { module } = await loadProfiles();
		expect(mocks.createLemmyClient.mock.calls.at(-1)?.[0]).toBe('https://lemmy.world');
		expect(lastClientOptions().jwt).toBe('main-jwt');

		module.setProfile(other);
		expect(mocks.createLemmyClient.mock.calls.at(-1)?.[0]).toBe('https://other.example');
		expect(lastClientOptions().jwt).toBe('other-jwt');
		expect(lastClientOptions()).not.toHaveProperty('useProfile');

		module.setProfile(second);
		expect(mocks.createLemmyClient.mock.calls.at(-1)?.[0]).toBe('https://lemmy.world');
		expect(lastClientOptions().jwt).toBe('second-jwt');
	});

	it('ignores expiry from a stale client but honors the current profile callback', async () => {
		const { location } = mockBrowser();
		const { module } = await loadProfiles();
		const mainExpire = lastClientOptions().onExpire;

		module.setProfile(second);
		const secondExpire = lastClientOptions().onExpire;
		await mainExpire();
		expect(location.href).toBe('https://fedi-front.test/lemmy.world');

		await secondExpire();
		expect(location.href).toBe(`/instance?expired=${second.id}`);
	});

	it('ignores expiry from an earlier login of the same account', async () => {
		const { location } = mockBrowser();
		const { module } = await loadProfiles();
		module.setProfile(second);
		const previousLoginExpire = lastClientOptions().onExpire;

		module.addProfile('lemmy.world', { name: 'second' } as Person, 'renewed-second-jwt');
		expect(lastClientOptions().jwt).toBe('renewed-second-jwt');
		await previousLoginExpire();
		expect(location.href).toBe('https://fedi-front.test/lemmy.world');

		await lastClientOptions().onExpire();
		expect(location.href).toBe(`/instance?expired=${second.id}`);
	});

	it('keeps fallback guest clients anonymous', async () => {
		mockBrowser();
		const { module } = await loadProfiles();
		module.setProfile(module.getFallbackProfile());

		expect(lastClientOptions().jwt).toBeUndefined();
		expect(lastClientOptions()).not.toHaveProperty('useProfile');
	});
});

describe('instance default profile mirror', () => {
	it('reloads the default badge when the active instance changes', async () => {
		mockBrowser();
		const { module } = await loadProfiles();
		const { get } = await import('svelte/store');
		expect(get(module.instanceDefaultProfileId)).toBe(main.id);

		module.instance.set('other.example');
		expect(get(module.instanceDefaultProfileId)).toBe(other.id);

		module.instance.set('lemmy.world');
		expect(get(module.instanceDefaultProfileId)).toBe(main.id);
	});
});
