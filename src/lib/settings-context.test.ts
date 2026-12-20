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

	it('toggles the NSFW quick action between blur and hide', async () => {
		vi.stubGlobal('window', { innerWidth: 1024 });
		const { AlexandriteSettingsDefaults, nextNsfwBlurSetting } = await import('./settings-context');

		expect(AlexandriteSettingsDefaults.nsfwImageHandling).toBe('HIDE');
		expect(nextNsfwBlurSetting('HIDE')).toBe('BLUR');
		expect(nextNsfwBlurSetting('SHOW')).toBe('BLUR');
		expect(nextNsfwBlurSetting('BLUR')).toBe('HIDE');
	});
});
