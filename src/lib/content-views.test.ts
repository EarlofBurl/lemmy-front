import { describe, expect, it, vi } from 'vitest';
import type { GetModlogResponse, ModRemovePostView } from 'lemmy-js-client';

const mocks = vi.hoisted(() => ({ instance: 'active.example' }));

vi.mock('./profiles/profiles', () => ({
	profile: {
		subscribe(run: (value: unknown) => void) {
			run({ instance: mocks.instance });
			return () => undefined;
		}
	}
}));

import { modlogToContentView, modRemovePostViewToContentView } from './content-views';

const removedPost = {
	mod_remove_post: { id: 1, when_: '2026-01-01T00:00:00Z', reason: '', removed: true },
	post: { id: 42, name: 'Hello' },
	community: { id: 1 }
} as unknown as ModRemovePostView;

const modlogs = {
	removed_posts: [removedPost],
	locked_posts: [],
	featured_posts: [],
	removed_comments: [],
	removed_communities: [],
	banned_from_community: [],
	banned: [],
	added_to_community: [],
	transferred_to_community: [],
	added: [],
	admin_purged_persons: [],
	admin_purged_communities: [],
	admin_purged_posts: [],
	admin_purged_comments: [],
	hidden_communities: []
} as unknown as GetModlogResponse;

describe('modlog target instance', () => {
	it('uses the requesting instance instead of a stale global mirror', () => {
		mocks.instance = 'active.example';
		const converted = modlogToContentView(modlogs, 'request.example');

		expect(converted).toHaveLength(1);
		expect(converted[0].target.href).toBe('/request.example/post/42');
	});

	it('reads the current instance for compatible direct converter calls', () => {
		mocks.instance = 'first.example';
		expect(modRemovePostViewToContentView(removedPost).target.href).toBe('/first.example/post/42');

		mocks.instance = 'second.example';
		expect(modRemovePostViewToContentView(removedPost).target.href).toBe('/second.example/post/42');
	});
});
