import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	createLemmyClient: vi.fn(),
	ensureSoftwareProfile: vi.fn(),
	profileHasCapability: vi.fn(),
	getSite: vi.fn()
}));

vi.mock('$lib/config', () => ({ config: { forcedInstance: '' } }));
vi.mock('$lib/lemmy-client', () => ({ createLemmyClient: mocks.createLemmyClient }));
vi.mock('$lib/piefed/software', () => ({
	ensureSoftwareProfile: mocks.ensureSoftwareProfile,
	profileHasCapability: mocks.profileHasCapability
}));

import { load } from './+page';

beforeEach(() => {
	vi.clearAllMocks();
	mocks.ensureSoftwareProfile.mockResolvedValue({ profile: { api: 'lemmy-v3' } });
	mocks.profileHasCapability.mockReturnValue(true);
	mocks.getSite.mockResolvedValue({ site: 'ok' });
	mocks.createLemmyClient.mockReturnValue({ client: { getSite: mocks.getSite } });
});

describe('signup load authentication', () => {
	it('creates the registration client without inheriting active-profile credentials', async () => {
		await load({ params: { instance: 'other.example' } } as unknown as Parameters<typeof load>[0]);

		expect(mocks.createLemmyClient).toHaveBeenCalledTimes(1);
		expect(mocks.createLemmyClient).toHaveBeenCalledWith('https://other.example');
		expect(mocks.createLemmyClient.mock.calls[0]).toHaveLength(1);
		expect(mocks.getSite).toHaveBeenCalledTimes(1);
	});
});
