export type HotkeyContext = 'feed' | 'post';

export const HOTKEY_ACTION_IDS = [
	'nextItem',
	'previousItem',
	'nextTopLevel',
	'previousTopLevel',
	'openPost',
	'closePost',
	'upvoteItem',
	'downvoteItem',
	'saveItem',
	'upvotePost',
	'downvotePost',
	'savePost'
] as const;

export type HotkeyAction = (typeof HOTKEY_ACTION_IDS)[number];

export interface HotkeyBinding {
	key: string;
	ctrl: boolean;
	meta: boolean;
	alt: boolean;
	shift: boolean;
}

export interface HotkeyActionDef {
	id: HotkeyAction;
	contexts: readonly HotkeyContext[];
	label: string;
	help: Partial<Record<HotkeyContext, string>>;
}

export const HOTKEY_ACTION_DEFS: readonly HotkeyActionDef[] = [
	{
		id: 'nextItem',
		contexts: ['feed', 'post'],
		label: 'Next post / comment',
		help: { feed: 'Scroll to the next post or comment', post: 'Scroll to the next comment' }
	},
	{
		id: 'previousItem',
		contexts: ['feed', 'post'],
		label: 'Previous post / comment',
		help: { feed: 'Scroll to the previous post or comment', post: 'Scroll to the previous comment' }
	},
	{
		id: 'nextTopLevel',
		contexts: ['post'],
		label: 'Next top-level comment / search result',
		help: { post: 'Scroll to the next top-level comment, or next search result if searching' }
	},
	{
		id: 'previousTopLevel',
		contexts: ['post'],
		label: 'Previous top-level comment / search result',
		help: { post: 'Scroll to the previous top-level comment, or previous search result if searching' }
	},
	{
		id: 'openPost',
		contexts: ['feed'],
		label: 'Open current post',
		help: { feed: 'Open the current post' }
	},
	{
		id: 'closePost',
		contexts: ['post'],
		label: 'Close current post',
		help: { post: 'Close the current post (with confirmation when a comment is unsubmitted)' }
	},
	{
		id: 'upvoteItem',
		contexts: ['feed', 'post'],
		label: 'Upvote current post / comment',
		help: { feed: 'Upvote the current post or comment', post: 'Upvote the current comment' }
	},
	{
		id: 'downvoteItem',
		contexts: ['feed', 'post'],
		label: 'Downvote current post / comment',
		help: { feed: 'Downvote the current post or comment', post: 'Downvote the current comment' }
	},
	{
		id: 'saveItem',
		contexts: ['feed', 'post'],
		label: 'Save / unsave current post / comment',
		help: { feed: 'Save/unsave the current post or comment', post: 'Save/unsave the current comment' }
	},
	{
		id: 'upvotePost',
		contexts: ['post'],
		label: 'Upvote post while viewing comments',
		help: { post: 'Upvote the post' }
	},
	{
		id: 'downvotePost',
		contexts: ['post'],
		label: 'Downvote post while viewing comments',
		help: { post: 'Downvote the post' }
	},
	{
		id: 'savePost',
		contexts: ['post'],
		label: 'Save / unsave post while viewing comments',
		help: { post: 'Save/unsave the post' }
	}
];

export type HotkeyMap = Record<HotkeyAction, HotkeyBinding>;

export interface HotkeyConflict {
	context: HotkeyContext;
	actions: [HotkeyAction, HotkeyAction];
}

export function makeHotkeyBinding(key: string, modifiers: Partial<Omit<HotkeyBinding, 'key'>> = {}): HotkeyBinding {
	return {
		key,
		ctrl: modifiers.ctrl ?? false,
		meta: modifiers.meta ?? false,
		alt: modifiers.alt ?? false,
		shift: modifiers.shift ?? false
	};
}

export const DEFAULT_HOTKEY_MAP: HotkeyMap = {
	nextItem: makeHotkeyBinding('j'),
	previousItem: makeHotkeyBinding('k'),
	nextTopLevel: makeHotkeyBinding('j', { shift: true }),
	previousTopLevel: makeHotkeyBinding('k', { shift: true }),
	openPost: makeHotkeyBinding('Enter'),
	closePost: makeHotkeyBinding('Escape'),
	upvoteItem: makeHotkeyBinding('a'),
	downvoteItem: makeHotkeyBinding('z'),
	saveItem: makeHotkeyBinding('s'),
	upvotePost: makeHotkeyBinding('a', { shift: true }),
	downvotePost: makeHotkeyBinding('z', { shift: true }),
	savePost: makeHotkeyBinding('s', { shift: true })
};

export function defaultHotkeyMap(): HotkeyMap {
	return Object.fromEntries(HOTKEY_ACTION_IDS.map((id) => [id, { ...DEFAULT_HOTKEY_MAP[id] }])) as HotkeyMap;
}

const MODIFIER_KEYS = new Set([
	'shift',
	'control',
	'ctrl',
	'alt',
	'altgraph',
	'numlock',
	'scrolllock',
	'meta',
	'cmd',
	'command',
	'capslock',
	'fn',
	'fnlock',
	'hyper',
	'super',
	'symbol',
	'symbollock',
	'os'
]);
const INVALID_KEYS = new Set(['dead', 'unidentified', 'process']);
const NAMED_KEYS = [
	'Enter',
	'Escape',
	'ArrowUp',
	'ArrowDown',
	'ArrowLeft',
	'ArrowRight',
	'Backspace',
	'Delete',
	'Tab',
	'Home',
	'End',
	'PageUp',
	'PageDown'
];

function normalizeKey(value: string): string | null {
	if (value === ' ') {
		return ' ';
	}
	const trimmed = value.trim();
	if (!trimmed) {
		return null;
	}
	const lower = trimmed.toLowerCase();
	if (MODIFIER_KEYS.has(lower) || INVALID_KEYS.has(lower)) {
		return null;
	}
	if (lower === 'space' || lower === 'spacebar') {
		return ' ';
	}
	if (lower === 'esc') {
		return 'Escape';
	}
	if (lower === 'return') {
		return 'Enter';
	}
	if (trimmed.length === 1) {
		return lower;
	}
	return NAMED_KEYS.find((key) => key.toLowerCase() === lower) ?? trimmed;
}

export function normalizeHotkeyBinding(value: unknown): HotkeyBinding | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		return null;
	}
	const raw = value as Record<string, unknown>;
	const key = typeof raw.key === 'string' ? normalizeKey(raw.key) : null;
	if (!key) {
		return null;
	}
	for (const modifier of ['ctrl', 'meta', 'alt', 'shift'] as const) {
		if (raw[modifier] !== undefined && typeof raw[modifier] !== 'boolean') {
			return null;
		}
	}
	return {
		key,
		ctrl: raw.ctrl === true,
		meta: raw.meta === true,
		alt: raw.alt === true,
		shift: raw.shift === true
	};
}

export function hotkeyFromEvent(event: KeyboardEvent): HotkeyBinding | null {
	if (event.isComposing) {
		return null;
	}
	return normalizeHotkeyBinding({
		key: event.key,
		ctrl: event.ctrlKey,
		meta: event.metaKey,
		alt: event.altKey,
		shift: event.shiftKey
	});
}

export function hotkeyEquals(a: HotkeyBinding, b: HotkeyBinding): boolean {
	return a.key === b.key && a.ctrl === b.ctrl && a.meta === b.meta && a.alt === b.alt && a.shift === b.shift;
}

export function formatHotkey(binding: HotkeyBinding): string {
	const parts: string[] = [];
	if (binding.ctrl) parts.push('Ctrl');
	if (binding.meta) parts.push('Meta');
	if (binding.alt) parts.push('Alt');
	if (binding.shift) parts.push('Shift');
	parts.push(binding.key === ' ' ? 'Space' : binding.key);
	return parts.join('+');
}

export function formatHotkeyContexts(def: HotkeyActionDef): string {
	return def.contexts.map((context) => (context === 'feed' ? 'Feed' : 'Post')).join(' + ');
}

export function isReservedHotkey(binding: HotkeyBinding): boolean {
	const reserved = [
		makeHotkeyBinding('b', { ctrl: true }),
		makeHotkeyBinding('b', { meta: true }),
		makeHotkeyBinding('i', { ctrl: true }),
		makeHotkeyBinding('i', { meta: true }),
		makeHotkeyBinding('Enter', { ctrl: true }),
		makeHotkeyBinding('Enter', { meta: true })
	];
	return reserved.some((candidate) => hotkeyEquals(binding, candidate));
}

export function findHotkeyConflicts(map: HotkeyMap): HotkeyConflict[] {
	const conflicts: HotkeyConflict[] = [];
	for (let i = 0; i < HOTKEY_ACTION_DEFS.length; i++) {
		for (let j = i + 1; j < HOTKEY_ACTION_DEFS.length; j++) {
			const a = HOTKEY_ACTION_DEFS[i];
			const b = HOTKEY_ACTION_DEFS[j];
			for (const context of a.contexts) {
				if (b.contexts.includes(context) && hotkeyEquals(map[a.id], map[b.id])) {
					conflicts.push({ context, actions: [a.id, b.id] });
				}
			}
		}
	}
	return conflicts;
}

export function findHotkeyAction(map: HotkeyMap, context: HotkeyContext, event: KeyboardEvent): HotkeyAction | null {
	const binding = hotkeyFromEvent(event);
	if (!binding) {
		return null;
	}
	for (const def of HOTKEY_ACTION_DEFS) {
		if (def.contexts.includes(context) && hotkeyEquals(map[def.id], binding)) {
			return def.id;
		}
	}
	return null;
}

export function normalizeHotkeyMap(value: unknown): HotkeyMap {
	const defaults = defaultHotkeyMap();
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		return defaults;
	}
	const raw = value as Record<string, unknown>;
	const validActions = new Set<string>(HOTKEY_ACTION_IDS);
	if (Object.keys(raw).some((key) => !validActions.has(key))) {
		return defaults;
	}

	const candidate = defaultHotkeyMap();
	for (const id of HOTKEY_ACTION_IDS) {
		if (raw[id] === undefined) {
			continue;
		}
		const binding = normalizeHotkeyBinding(raw[id]);
		if (!binding || isReservedHotkey(binding)) {
			return defaults;
		}
		candidate[id] = binding;
	}
	return findHotkeyConflicts(candidate).length > 0 ? defaults : candidate;
}
