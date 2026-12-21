import { describe, expect, it, vi } from 'vitest';
import { load } from './+page';

describe('inbox load profile scope', () => {
	it('returns the committed parent profile ID with the query', async () => {
		const parent = vi.fn().mockResolvedValue({ profileId: 'profile:alice@lemmy.world' });
		const result = await load({
			url: new URL('https://fedi-front.test/lemmy.world/inbox?type=All&listing=Replies&sort=Old'),
			parent
		} as unknown as Parameters<typeof load>[0]);

		expect(parent).toHaveBeenCalledOnce();
		expect(result).toMatchObject({
			profileId: 'profile:alice@lemmy.world',
			query: { type: 'All', listing: 'Replies', sort: 'Old' }
		});
	});
});
