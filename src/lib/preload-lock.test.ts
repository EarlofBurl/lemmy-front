import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const attribute = 'data-sveltekit-preload-data';

function createDocument(initialValue?: string): Document {
	const attributes = new Map<string, string>();
	if (initialValue !== undefined) {
		attributes.set(attribute, initialValue);
	}
	return {
		body: {
			hasAttribute: (name: string) => attributes.has(name),
			getAttribute: (name: string) => attributes.get(name) ?? null,
			setAttribute: (name: string, value: string) => attributes.set(name, value),
			removeAttribute: (name: string) => attributes.delete(name)
		}
	} as unknown as Document;
}

let documentStub: Document;

beforeEach(() => {
	// The helper keeps module-level state, so every test gets a fresh module.
	vi.resetModules();
	documentStub = createDocument('tap');
	vi.stubGlobal('document', documentStub);
});

afterEach(() => {
	vi.unstubAllGlobals();
});

function loadPreloadLock() {
	return import('./preload-lock');
}

describe('preload-lock', () => {
	it('disables preload data and restores tap on release', async () => {
		const { acquirePreloadDataLock } = await loadPreloadLock();
		const release = acquirePreloadDataLock();
		expect(documentStub.body.getAttribute(attribute)).toBe('off');
		release();
		expect(documentStub.body.getAttribute(attribute)).toBe('tap');
	});

	it('keeps the lock until the last nested release in either order', async () => {
		const { acquirePreloadDataLock } = await loadPreloadLock();
		const releaseFirst = acquirePreloadDataLock();
		const releaseSecond = acquirePreloadDataLock();
		releaseFirst();
		expect(documentStub.body.getAttribute(attribute)).toBe('off');
		releaseSecond();
		expect(documentStub.body.getAttribute(attribute)).toBe('tap');

		const releaseThird = acquirePreloadDataLock();
		const releaseFourth = acquirePreloadDataLock();
		releaseFourth();
		expect(documentStub.body.getAttribute(attribute)).toBe('off');
		releaseThird();
		expect(documentStub.body.getAttribute(attribute)).toBe('tap');
	});

	it('treats repeated releases as no-ops', async () => {
		const { acquirePreloadDataLock } = await loadPreloadLock();
		const releaseFirst = acquirePreloadDataLock();
		const releaseSecond = acquirePreloadDataLock();
		releaseFirst();
		releaseFirst();
		expect(documentStub.body.getAttribute(attribute)).toBe('off');
		releaseSecond();
		releaseSecond();
		expect(documentStub.body.getAttribute(attribute)).toBe('tap');
	});

	it('restores an explicitly empty attribute', async () => {
		documentStub = createDocument('');
		vi.stubGlobal('document', documentStub);
		const { acquirePreloadDataLock } = await loadPreloadLock();
		const release = acquirePreloadDataLock();
		release();
		expect(documentStub.body.hasAttribute(attribute)).toBe(true);
		expect(documentStub.body.getAttribute(attribute)).toBe('');
	});

	it('removes the attribute on release when it was initially missing', async () => {
		documentStub = createDocument();
		vi.stubGlobal('document', documentStub);
		const { acquirePreloadDataLock } = await loadPreloadLock();
		const release = acquirePreloadDataLock();
		expect(documentStub.body.getAttribute(attribute)).toBe('off');
		release();
		expect(documentStub.body.hasAttribute(attribute)).toBe(false);
		expect(documentStub.body.getAttribute(attribute)).toBeNull();
	});

	it('is a no-op without a document (server-side rendering)', async () => {
		vi.stubGlobal('document', undefined);
		const { acquirePreloadDataLock } = await loadPreloadLock();
		const release = acquirePreloadDataLock();
		expect(() => release()).not.toThrow();
	});
});
