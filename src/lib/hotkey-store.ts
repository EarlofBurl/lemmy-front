import type { Writable } from 'svelte/store';
import { defaultHotkeyMap, normalizeHotkeyMap, type HotkeyMap } from './hotkeys';
import { localStorageBackedStore } from './utils';

export function createHotkeyMapStore(): Writable<HotkeyMap> {
	const stored = localStorageBackedStore<unknown>('navigation-hotkeys', defaultHotkeyMap(), {
		schemaVersion: 1
	});
	return {
		subscribe: (run) => stored.subscribe((value) => run(normalizeHotkeyMap(value))),
		set: (value) => stored.set(normalizeHotkeyMap(value)),
		update: (updater) => stored.update((value) => normalizeHotkeyMap(updater(normalizeHotkeyMap(value))))
	};
}
