import { afterEach, describe, expect, it, vi } from 'vitest';
import { get, writable } from 'svelte/store';
import type { NSFWImageHandling } from './settings-context';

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

	it('resolves temporary NSFW blur without changing the basis mode', async () => {
		vi.stubGlobal('window', { innerWidth: 1024 });
		const { AlexandriteSettingsDefaults, resolveNsfwImageHandling, nextNsfwQuickBlur } = await import(
			'./settings-context'
		);

		expect(AlexandriteSettingsDefaults.nsfwImageHandling).toBe('HIDE');
		expect(AlexandriteSettingsDefaults.nsfwQuickBlur).toBe(false);
		expect(resolveNsfwImageHandling('HIDE', false)).toBe('HIDE');
		expect(resolveNsfwImageHandling('SHOW', false)).toBe('SHOW');
		expect(resolveNsfwImageHandling('HIDE', true)).toBe('BLUR');
		expect(resolveNsfwImageHandling('SHOW', true)).toBe('BLUR');
		expect(resolveNsfwImageHandling('BLUR', true)).toBe('BLUR');
		expect(nextNsfwQuickBlur(false, 'SHOW')).toBe(true);
		expect(nextNsfwQuickBlur(true, 'SHOW')).toBe(false);
		expect(nextNsfwQuickBlur(true, 'BLUR')).toBe(false);

		const basis = writable<NSFWImageHandling>('SHOW');
		const quickBlur = writable(false);
		quickBlur.set(nextNsfwQuickBlur(get(quickBlur), get(basis)));
		expect(get(basis)).toBe('SHOW');
		expect(resolveNsfwImageHandling(get(basis), get(quickBlur))).toBe('BLUR');
		quickBlur.set(nextNsfwQuickBlur(get(quickBlur), get(basis)));
		expect(get(basis)).toBe('SHOW');
		expect(resolveNsfwImageHandling(get(basis), get(quickBlur))).toBe('SHOW');
	});
});
