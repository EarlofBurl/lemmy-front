import { describe, expect, it } from 'vitest';
import {
	DEFAULT_HOTKEY_MAP,
	HOTKEY_ACTION_DEFS,
	HOTKEY_ACTION_IDS,
	defaultHotkeyMap,
	findHotkeyAction,
	findHotkeyConflicts,
	formatHotkey,
	hotkeyFromEvent,
	isReservedHotkey,
	makeHotkeyBinding,
	normalizeHotkeyBinding,
	normalizeHotkeyMap
} from './hotkeys';

function keyboardEvent(
	key: string,
	modifiers: Partial<Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'isComposing'>> = {}
): KeyboardEvent {
	return {
		key,
		ctrlKey: false,
		metaKey: false,
		altKey: false,
		shiftKey: false,
		isComposing: false,
		...modifiers
	} as KeyboardEvent;
}

describe('hotkey registry', () => {
	it('defines every action exactly once with the intended defaults', () => {
		expect(HOTKEY_ACTION_DEFS.map((def) => def.id).sort()).toEqual([...HOTKEY_ACTION_IDS].sort());
		expect(new Set(HOTKEY_ACTION_DEFS.map((def) => def.id)).size).toBe(HOTKEY_ACTION_IDS.length);
		expect(DEFAULT_HOTKEY_MAP.nextItem).toEqual(makeHotkeyBinding('j'));
		expect(DEFAULT_HOTKEY_MAP.nextTopLevel).toEqual(makeHotkeyBinding('j', { shift: true }));
		expect(DEFAULT_HOTKEY_MAP.upvotePost).toEqual(makeHotkeyBinding('a', { shift: true }));
		expect(findHotkeyConflicts(DEFAULT_HOTKEY_MAP)).toEqual([]);
	});

	it('returns independent default maps', () => {
		const map = defaultHotkeyMap();
		map.nextItem.key = 'x';
		expect(DEFAULT_HOTKEY_MAP.nextItem.key).toBe('j');
		expect(defaultHotkeyMap().nextItem.key).toBe('j');
	});
});

describe('hotkey capture and formatting', () => {
	it('uses event.key characters so Neo2 layer characters work', () => {
		expect(hotkeyFromEvent(keyboardEvent('ä'))).toEqual(makeHotkeyBinding('ä'));
		expect(hotkeyFromEvent(keyboardEvent('J', { shiftKey: true }))).toEqual(makeHotkeyBinding('j', { shift: true }));
		expect(hotkeyFromEvent(keyboardEvent('Esc'))).toEqual(makeHotkeyBinding('Escape'));
		expect(hotkeyFromEvent(keyboardEvent(' '))).toEqual(makeHotkeyBinding(' '));
	});

	it('rejects modifier-only, dead and composing keys', () => {
		expect(hotkeyFromEvent(keyboardEvent('Shift', { shiftKey: true }))).toBeNull();
		expect(hotkeyFromEvent(keyboardEvent('Control', { ctrlKey: true }))).toBeNull();
		expect(hotkeyFromEvent(keyboardEvent('AltGraph', { altKey: true, ctrlKey: true }))).toBeNull();
		expect(hotkeyFromEvent(keyboardEvent('Dead'))).toBeNull();
		expect(hotkeyFromEvent(keyboardEvent('a', { isComposing: true }))).toBeNull();
		expect(normalizeHotkeyBinding({ key: '   ' })).toBeNull();
	});

	it('formats all modifiers and space consistently', () => {
		expect(formatHotkey(makeHotkeyBinding('j', { shift: true }))).toBe('Shift+j');
		expect(formatHotkey(makeHotkeyBinding(' ', { ctrl: true, meta: true, alt: true, shift: true }))).toBe(
			'Ctrl+Meta+Alt+Shift+Space'
		);
	});
});

describe('hotkey dispatch and validation', () => {
	it('matches exact modifiers and context-specific actions', () => {
		const map = defaultHotkeyMap();
		expect(findHotkeyAction(map, 'feed', keyboardEvent('j'))).toBe('nextItem');
		expect(findHotkeyAction(map, 'feed', keyboardEvent('J', { shiftKey: true }))).toBeNull();
		expect(findHotkeyAction(map, 'post', keyboardEvent('J', { shiftKey: true }))).toBe('nextTopLevel');
		expect(findHotkeyAction(map, 'post', keyboardEvent('A', { shiftKey: true }))).toBe('upvotePost');
		expect(findHotkeyAction(map, 'feed', keyboardEvent('a', { ctrlKey: true }))).toBeNull();
	});

	it('supports custom Neo2 characters', () => {
		const map = defaultHotkeyMap();
		map.nextItem = makeHotkeyBinding('ä');
		expect(findHotkeyAction(map, 'feed', keyboardEvent('ä'))).toBe('nextItem');
		expect(findHotkeyAction(map, 'feed', keyboardEvent('j'))).toBeNull();
	});

	it('detects conflicts only in shared contexts', () => {
		const disjoint = defaultHotkeyMap();
		disjoint.closePost = makeHotkeyBinding('Enter');
		expect(findHotkeyConflicts(disjoint)).toEqual([]);

		const conflicting = defaultHotkeyMap();
		conflicting.upvoteItem = makeHotkeyBinding('j');
		expect(findHotkeyConflicts(conflicting)).toEqual([
			{ context: 'feed', actions: ['nextItem', 'upvoteItem'] },
			{ context: 'post', actions: ['nextItem', 'upvoteItem'] }
		]);
	});

	it('reserves editor and submit shortcuts', () => {
		expect(isReservedHotkey(makeHotkeyBinding('b', { ctrl: true }))).toBe(true);
		expect(isReservedHotkey(makeHotkeyBinding('i', { meta: true }))).toBe(true);
		expect(isReservedHotkey(makeHotkeyBinding('Enter', { ctrl: true }))).toBe(true);
		expect(isReservedHotkey(makeHotkeyBinding('b', { ctrl: true, alt: true }))).toBe(false);
	});

	it('accepts valid partial maps and safely rejects invalid stored maps', () => {
		const custom = defaultHotkeyMap();
		custom.nextItem = makeHotkeyBinding('ä');
		expect(normalizeHotkeyMap({ nextItem: { key: 'Ä' } })).toEqual({
			...defaultHotkeyMap(),
			nextItem: makeHotkeyBinding('ä')
		});
		expect(normalizeHotkeyMap(custom)).toEqual(custom);
		expect(normalizeHotkeyMap({ unknown: makeHotkeyBinding('x') })).toEqual(defaultHotkeyMap());
		expect(normalizeHotkeyMap({ nextItem: makeHotkeyBinding('b', { ctrl: true }) })).toEqual(defaultHotkeyMap());
		expect(
			normalizeHotkeyMap({
				nextItem: makeHotkeyBinding('x'),
				upvoteItem: makeHotkeyBinding('x')
			})
		).toEqual(defaultHotkeyMap());
		expect(normalizeHotkeyMap(null)).toEqual(defaultHotkeyMap());
	});
});
