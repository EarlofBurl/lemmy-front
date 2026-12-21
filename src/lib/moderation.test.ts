import { describe, expect, it } from 'vitest';
import type { GetSiteResponse } from 'lemmy-js-client';
import { siteUserCanModerate } from './moderation';

function siteWithUser(admin: boolean, moderates: number): GetSiteResponse {
	return {
		my_user: {
			local_user_view: { local_user: { admin } },
			moderates: Array.from({ length: moderates }, (_, id) => ({ community: { id } }))
		}
	} as GetSiteResponse;
}

describe('siteUserCanModerate', () => {
	it('rejects guests and normal users', () => {
		expect(siteUserCanModerate({})).toBe(false);
		expect(siteUserCanModerate(siteWithUser(false, 0))).toBe(false);
	});

	it('accepts community moderators', () => {
		expect(siteUserCanModerate(siteWithUser(false, 1))).toBe(true);
	});

	it('accepts instance admins even without a moderated community', () => {
		expect(siteUserCanModerate(siteWithUser(true, 0))).toBe(true);
	});
});
