import { afterEach, it, describe, expect, vi } from 'vitest';
import {
	CrossTabMessageTypes,
	localStorageSet,
	isElementEditable,
	isInteractiveElementBetween,
	submitOnHardEnter,
	weakOnClick
} from './utils';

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
