import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHotkeyMapStore } from './hotkey-store';
import { defaultHotkeyMap, makeHotkeyBinding, type HotkeyMap } from './hotkeys';

const STORAGE_KEY = 'alexandrite-setting-navigation-hotkeys-v1';

function mockLocalStorage() {
	const values = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => values.set(key, value)
	});
	return values;
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('hotkey map store', () => {
	it('persists normalized custom bindings under the versioned settings key', () => {
		const values = mockLocalStorage();
		const store = createHotkeyMapStore();
		let current: HotkeyMap | undefined;
		const unsubscribe = store.subscribe((value) => (current = value));

		store.update((map) => {
			map.nextItem = makeHotkeyBinding('ä');
			return map;
		});

		expect(current?.nextItem).toEqual(makeHotkeyBinding('ä'));
		expect(values.get(STORAGE_KEY)).toBe(JSON.stringify(current));
		unsubscribe();
	});

	it('falls back to defaults for invalid stored maps and invalid writes', () => {
		const values = mockLocalStorage();
		values.set(STORAGE_KEY, JSON.stringify({ nextItem: makeHotkeyBinding('b', { ctrl: true }) }));
		const store = createHotkeyMapStore();
		let current: HotkeyMap | undefined;
		const unsubscribe = store.subscribe((value) => (current = value));
		expect(current).toEqual(defaultHotkeyMap());

		const conflicting = defaultHotkeyMap();
		conflicting.nextItem = makeHotkeyBinding('x');
		conflicting.upvoteItem = makeHotkeyBinding('x');
		store.set(conflicting);
		expect(current).toEqual(defaultHotkeyMap());
		expect(values.get(STORAGE_KEY)).toBe(JSON.stringify(defaultHotkeyMap()));
		unsubscribe();
	});
});
