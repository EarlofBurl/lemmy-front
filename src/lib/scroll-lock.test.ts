import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function createDocument(): Document {
	return { body: { style: { overflow: '' } } } as unknown as Document;
}

let documentStub: Document;

beforeEach(() => {
	// The helper keeps module-level state, so every test gets a fresh module.
	vi.resetModules();
	documentStub = createDocument();
	vi.stubGlobal('document', documentStub);
});

afterEach(() => {
	vi.unstubAllGlobals();
});

function loadScrollLock() {
	return import('./scroll-lock');
}

describe('scroll-lock', () => {
	it('locks the body and restores the empty overflow on release', async () => {
		const { acquireBodyScrollLock } = await loadScrollLock();
		const release = acquireBodyScrollLock();
		expect(documentStub.body.style.overflow).toBe('hidden');
		release();
		expect(documentStub.body.style.overflow).toBe('');
	});

	it('restores a prior inline overflow value after the last release', async () => {
		documentStub.body.style.overflow = 'auto';
		const { acquireBodyScrollLock } = await loadScrollLock();
		const release = acquireBodyScrollLock();
		expect(documentStub.body.style.overflow).toBe('hidden');
		release();
		expect(documentStub.body.style.overflow).toBe('auto');
	});

	it('keeps the lock until the last release when nested locks release in acquisition order', async () => {
		const { acquireBodyScrollLock } = await loadScrollLock();
		const releaseFirst = acquireBodyScrollLock();
		const releaseSecond = acquireBodyScrollLock();
		expect(documentStub.body.style.overflow).toBe('hidden');
		releaseFirst();
		expect(documentStub.body.style.overflow).toBe('hidden');
		releaseSecond();
		expect(documentStub.body.style.overflow).toBe('');
	});

	it('keeps the lock until the last release when nested locks release in reverse order', async () => {
		const { acquireBodyScrollLock } = await loadScrollLock();
		const releaseFirst = acquireBodyScrollLock();
		const releaseSecond = acquireBodyScrollLock();
		expect(documentStub.body.style.overflow).toBe('hidden');
		releaseSecond();
		expect(documentStub.body.style.overflow).toBe('hidden');
		releaseFirst();
		expect(documentStub.body.style.overflow).toBe('');
	});

	it('restores the prior inline overflow only after the last nested release', async () => {
		documentStub.body.style.overflow = 'clip';
		const { acquireBodyScrollLock } = await loadScrollLock();
		const releaseFirst = acquireBodyScrollLock();
		const releaseSecond = acquireBodyScrollLock();
		releaseFirst();
		expect(documentStub.body.style.overflow).toBe('hidden');
		releaseSecond();
		expect(documentStub.body.style.overflow).toBe('clip');
	});

	it('treats a repeated release of the same handle as a no-op', async () => {
		const { acquireBodyScrollLock } = await loadScrollLock();
		const releaseFirst = acquireBodyScrollLock();
		const releaseSecond = acquireBodyScrollLock();
		releaseFirst();
		releaseFirst();
		expect(documentStub.body.style.overflow).toBe('hidden');
		releaseSecond();
		expect(documentStub.body.style.overflow).toBe('');
	});

	it('does not restore early when one of three nested locks is released', async () => {
		const { acquireBodyScrollLock } = await loadScrollLock();
		const releaseFirst = acquireBodyScrollLock();
		const releaseSecond = acquireBodyScrollLock();
		const releaseThird = acquireBodyScrollLock();
		releaseSecond();
		releaseThird();
		expect(documentStub.body.style.overflow).toBe('hidden');
		releaseFirst();
		expect(documentStub.body.style.overflow).toBe('');
	});

	it('is a no-op without a document (server-side rendering)', async () => {
		vi.stubGlobal('document', undefined);
		const { acquireBodyScrollLock } = await loadScrollLock();
		const release = acquireBodyScrollLock();
		expect(() => release()).not.toThrow();
	});
});
