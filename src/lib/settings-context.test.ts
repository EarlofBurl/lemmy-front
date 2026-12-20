import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('settings defaults', () => {
	it('keeps upvote milestone notifications opt-in and off by default', async () => {
		vi.stubGlobal('window', { innerWidth: 1024 });
		const { AlexandriteSettingsDefaults } = await import('./settings-context');

		expect(AlexandriteSettingsDefaults.upvoteMilestoneNotifications).toBe(false);
		expect(AlexandriteSettingsDefaults.notificationsEnabled).toBe(true);
	});
});
