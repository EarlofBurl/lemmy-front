import { afterEach, it, describe, expect, vi } from 'vitest';
import { get } from 'svelte/store';
import {
	CrossTabMessageTypes,
	localStorageBackedStore,
	localStorageGet,
	localStorageSet,
	isElementEditable,
	isInteractiveElementBetween,
	submitOnHardEnter,
	weakOnClick
} from './utils';

function createLocalStorageMock(initial: Record<string, string> = {}) {
	const values = new Map(Object.entries(initial));
	return {
		values,
		getItem: vi.fn((key: string) => values.get(key) ?? null),
		setItem: vi.fn((key: string, value: string) => {
			values.set(key, String(value));
		}),
		removeItem: vi.fn((key: string) => {
			values.delete(key);
		})
	};
}

function assertEnumValueUniqueness(enumName: string, enm: Record<string, string>) {
	// reverse of the enum, `value: key` to find conflicting names
	const foundValues = new Map<string, string>();
	for (const [name, val] of Object.entries(enm)) {
		if (foundValues.has(val)) {
			throw new Error(
				`Enum values for "${enumName}" are not unique: "${val}" is used by both "${name}" and "${foundValues.get(val)}"`
			);
		}
		foundValues.set(val, name);
	}
}

describe('cross tab messages', () => {
	it('message type enum values are unique', () => {
		expect(() => assertEnumValueUniqueness('CrossTabMessageTypes', CrossTabMessageTypes)).not.toThrow();
	});
});

describe('keyboard target detection', () => {
	it('recognizes native editable elements and contentEditable', () => {
		const input = { nodeName: 'INPUT' } as HTMLElement;
		const editable = {
			nodeName: 'div',
			isContentEditable: false,
			closest: (selector: string) => (selector.includes('contenteditable') ? {} : null)
		} as unknown as HTMLElement;
		const plain = {
			nodeName: 'div',
			isContentEditable: false,
			closest: () => null
		} as unknown as HTMLElement;

		expect(isElementEditable(input)).toBe(true);
		expect(isElementEditable(editable)).toBe(true);
		expect(isElementEditable(plain)).toBe(false);
		expect(isElementEditable(null)).toBe(false);
	});

	it('tolerates non-Element event targets', () => {
		const documentTarget = { nodeName: '#document' } as HTMLElement;
		expect(isElementEditable(documentTarget)).toBe(false);
		expect(isElementEditable({} as HTMLElement)).toBe(false);
		expect(isInteractiveElementBetween({} as HTMLElement, {} as HTMLElement)).toBe(false);
	});

	it('treats role=button and summary as interactive', () => {
		const roleButton = {};
		const target = {
			closest: (selector: string) => (selector === '[role="button"]' ? roleButton : null)
		} as unknown as HTMLElement;
		const container = { contains: (element: unknown) => element === roleButton } as unknown as HTMLElement;

		expect(isInteractiveElementBetween(container, target)).toBe(true);
	});

	it('can exclude the container itself when it owns the key handler', () => {
		const container = {
			contains: () => true,
			closest: (selector: string) => (selector === '[role="button"]' ? container : null)
		} as unknown as HTMLElement;

		expect(isInteractiveElementBetween(container, container)).toBe(true);
		expect(isInteractiveElementBetween(container, container, false)).toBeFalsy();

		const nestedButton = {};
		const nestedTarget = {
			closest: (selector: string) => (selector === '[role="button"]' ? nestedButton : null)
		} as unknown as HTMLElement;
		expect(isInteractiveElementBetween(container, nestedTarget, false)).toBe(true);
	});
});

describe('keyboard action cleanup', () => {
	it('handles weak button Enter once and respects defaultPrevented', () => {
		const listeners = new Map<string, (event: KeyboardEvent) => void>();
		const attributes = new Map<string, string>();
		const element: HTMLElement = {
			setAttribute: (name: string, value: string) => {
				attributes.set(name, value);
			},
			addEventListener: (type: string, listener: (event: KeyboardEvent) => void) => listeners.set(type, listener),
			removeEventListener: (type: string) => listeners.delete(type),
			contains: (candidate: unknown) => candidate === element
		} as unknown as HTMLElement;
		const target = {
			nodeName: 'div',
			isContentEditable: false,
			closest: (selector: string) =>
				selector === '[role="button"]' && attributes.get('role') === 'button' ? element : null
		} as unknown as HTMLElement;
		let clicks = 0;
		const action = weakOnClick(element, { onClick: () => clicks++ });
		expect(attributes.get('role')).toBe('button');
		const keydown = listeners.get('keydown')!;
		const event = {
			key: 'Enter',
			defaultPrevented: false,
			target,
			preventDefault(this: { defaultPrevented: boolean }) {
				this.defaultPrevented = true;
			}
		} as unknown as KeyboardEvent;

		keydown(event);
		expect(clicks).toBe(1);
		expect(event.defaultPrevented).toBe(true);

		keydown(event);
		expect(clicks).toBe(1);
		action.destroy();
		expect(listeners.size).toBe(0);
	});

	it('removes the hard-enter listener and hidden submit button on destroy', () => {
		const listeners = new Map<string, (event: KeyboardEvent) => void>();
		let submitRemoved = false;
		const submitButton = {
			style: {},
			classList: { add: () => {} },
			remove: () => (submitRemoved = true)
		};
		const form = {
			appendChild: () => {},
			addEventListener: (type: string, listener: (event: KeyboardEvent) => void) => listeners.set(type, listener),
			removeEventListener: (type: string) => listeners.delete(type)
		} as unknown as HTMLFormElement;
		vi.stubGlobal('document', { createElement: () => submitButton });

		try {
			const action = submitOnHardEnter(form);
			expect(listeners.size).toBe(1);
			action.destroy();
			expect(listeners.size).toBe(0);
			expect(submitRemoved).toBe(true);
		} finally {
			vi.unstubAllGlobals();
		}
	});
});

describe('localStorageSet', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('removes undefined and null without writing them back', () => {
		const removeItem = vi.fn(),
			setItem = vi.fn();
		vi.stubGlobal('localStorage', { removeItem, setItem });

		localStorageSet('undefined', undefined);
		localStorageSet<string | null>('null', null);

		expect(removeItem).toHaveBeenCalledTimes(2);
		expect(removeItem).toHaveBeenNthCalledWith(1, 'undefined');
		expect(removeItem).toHaveBeenNthCalledWith(2, 'null');
		expect(setItem).not.toHaveBeenCalled();
	});

	it('still writes false, zero and empty strings', () => {
		const removeItem = vi.fn(),
			setItem = vi.fn();
		vi.stubGlobal('localStorage', { removeItem, setItem });

		localStorageSet('false', false);
		localStorageSet('zero', 0);
		localStorageSet('empty', '');

		expect(setItem.mock.calls).toEqual([
			['false', 'false'],
			['zero', '0'],
			['empty', '""']
		]);
		expect(removeItem).not.toHaveBeenCalled();
	});
});

describe('localStorage legacy values', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('removes undefined and null only when null is not a valid default', () => {
		const storage = createLocalStorageMock({
			undefinedKey: 'undefined',
			nullKey: 'null',
			nullableKey: 'null'
		});
		vi.stubGlobal('localStorage', storage);

		expect(localStorageGet('undefinedKey', 'fallback')).toBe('fallback');
		expect(localStorageGet('nullKey', 'fallback')).toBe('fallback');
		expect(localStorageGet<string | null>('nullableKey', null)).toBeNull();
		expect(storage.removeItem.mock.calls).toEqual([['undefinedKey'], ['nullKey']]);
		expect(storage.values.has('nullableKey')).toBe(true);
	});

	it('preserves valid false, zero and empty-string values', () => {
		const storage = createLocalStorageMock({ falseKey: 'false', zeroKey: '0', emptyKey: '""' });
		vi.stubGlobal('localStorage', storage);

		expect(localStorageGet('falseKey', true)).toBe(false);
		expect(localStorageGet('zeroKey', 1)).toBe(0);
		expect(localStorageGet('emptyKey', 'fallback')).toBe('');
		expect(storage.removeItem).not.toHaveBeenCalled();
	});

	it('cleans legacy values in backed stores and removes later non-nullable null writes', () => {
		const key = 'alexandrite-setting-legacy-v0';
		const storage = createLocalStorageMock({ [key]: 'null' });
		vi.stubGlobal('localStorage', storage);
		const store = localStorageBackedStore('legacy', 'fallback');

		expect(get(store)).toBe('fallback');
		expect(storage.removeItem).toHaveBeenCalledWith(key);

		store.set('next');
		expect(storage.values.get(key)).toBe('"next"');
		store.set(null as unknown as string);
		expect(storage.values.has(key)).toBe(false);
	});

	it('preserves intentional nulls in nullable backed stores', () => {
		const key = 'alexandrite-setting-nullable-v0';
		const storage = createLocalStorageMock({ [key]: 'null' });
		vi.stubGlobal('localStorage', storage);
		const store = localStorageBackedStore<string | null>('nullable', null);

		expect(get(store)).toBeNull();
		expect(storage.removeItem).not.toHaveBeenCalled();

		store.set('dark');
		store.set(null);
		expect(storage.values.get(key)).toBe('null');
		expect(storage.removeItem).not.toHaveBeenCalled();
	});

	it('removes undefined writes from backed stores', () => {
		const key = 'alexandrite-setting-maybe-v0';
		const storage = createLocalStorageMock();
		vi.stubGlobal('localStorage', storage);
		const store = localStorageBackedStore<string | undefined>('maybe', 'fallback');

		store.set(undefined);
		store.update(() => undefined);
		expect(storage.removeItem).toHaveBeenCalledTimes(2);
		expect(storage.removeItem).toHaveBeenNthCalledWith(1, key);
		expect(storage.removeItem).toHaveBeenNthCalledWith(2, key);
		expect(storage.setItem).not.toHaveBeenCalled();
	});

	it('keeps setAlways behavior for malformed JSON', () => {
		const key = 'alexandrite-setting-always-v0';
		const storage = createLocalStorageMock({ [key]: '{broken' });
		vi.stubGlobal('localStorage', storage);
		const store = localStorageBackedStore('always', 'lemmy.world', { setAlways: true });

		expect(get(store)).toBe('lemmy.world');
		expect(storage.setItem).toHaveBeenCalledWith(key, '"lemmy.world"');
	});
});
