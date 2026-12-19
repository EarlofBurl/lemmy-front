import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ENABLE_KEY = 'fedi-front-freeze-diagnostics-enabled';
const EVENT_KEY = 'fedi-front-freeze-diagnostics-v1';

function createStorage(): Storage {
	const values = new Map<string, string>();
	return {
		get length() {
			return values.size;
		},
		clear: () => values.clear(),
		getItem: (key: string) => values.get(key) ?? null,
		key: (index: number) => Array.from(values.keys())[index] ?? null,
		removeItem: (key: string) => values.delete(key),
		setItem: (key: string, value: string) => values.set(key, value)
	} as Storage;
}

let storage: Storage;
let windowAddEventListener: ReturnType<typeof vi.fn>;
let diagnosticsModule: typeof import('./freeze-diagnostics') | undefined;

async function loadDiagnostics() {
	diagnosticsModule = await import('./freeze-diagnostics');
	return diagnosticsModule;
}

beforeEach(() => {
	vi.resetModules();
	storage = createStorage();
	vi.stubGlobal('localStorage', storage);
	vi.stubGlobal('PerformanceObserver', undefined);
	windowAddEventListener = vi.fn();
	vi.stubGlobal('window', {
		addEventListener: windowAddEventListener,
		removeEventListener: vi.fn(),
		location: { search: '' }
	});
});

afterEach(() => {
	if (diagnosticsModule) {
		diagnosticsModule.disableFreezeDiagnostics();
		diagnosticsModule.dumpFreezeDiagnostics();
		diagnosticsModule = undefined;
	}
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

function storedEvents() {
	const raw = storage.getItem(EVENT_KEY);
	return raw ? (JSON.parse(raw) as { events: Array<{ type: string; details?: Record<string, unknown> }> }).events : [];
}

describe('freeze diagnostics', () => {
	it('strips credentials and retains only safe query parameters', async () => {
		const { sanitizeDiagnosticUrl } = await loadDiagnostics();
		const result = sanitizeDiagnosticUrl(
			'https://lemmy.world/api/v3/comment/list?post_id=42&page=2&auth=secret&token=abc&foo=bar#private'
		);
		expect(result).toBe('https://lemmy.world/api/v3/comment/list?post_id=42&page=2');
		expect(result).not.toContain('secret');
		expect(result).not.toContain('abc');
		expect(result).not.toContain('foo');
		expect(result).not.toContain('private');
	});

	it('records only while enabled and inside a session, then persists', async () => {
		const diagnostics = await loadDiagnostics();
		vi.useFakeTimers();
		diagnostics.recordDiagnostic('disabled');
		diagnostics.enableFreezeDiagnostics();
		diagnostics.recordDiagnostic('no-session');
		expect(storage.getItem(EVENT_KEY)).toBeNull();

		diagnostics.startFreezeDiagnosticSession('test', { postId: 42 });
		diagnostics.recordDiagnostic('captured', { value: 1 });
		diagnostics.endFreezeDiagnosticSession('done');
		await vi.advanceTimersByTimeAsync(300);

		expect(storage.getItem(ENABLE_KEY)).toBe('1');
		expect(storedEvents().map((event) => event.type)).toEqual(['session-start', 'captured', 'session-end']);
		expect(storedEvents()[1].details).toEqual({ value: 1 });
	});

	it('caps the local buffer at 300 events', async () => {
		const diagnostics = await loadDiagnostics();
		diagnostics.enableFreezeDiagnostics();
		diagnostics.startFreezeDiagnosticSession('cap');
		for (let index = 0; index < 305; index++) {
			diagnostics.recordDiagnostic('fill', { index });
		}
		diagnostics.endFreezeDiagnosticSession('done');
		const dumped = JSON.parse(diagnostics.dumpFreezeDiagnostics()) as { events: unknown[] };
		expect(dumped.events).toHaveLength(300);
		expect(storedEvents()).toHaveLength(300);
		expect(storedEvents().at(-1)?.type).toBe('session-end');
	});

	it('records sanitized request success and failure without changing results', async () => {
		const diagnostics = await loadDiagnostics();
		diagnostics.enableFreezeDiagnostics();
		diagnostics.startFreezeDiagnosticSession('requests');
		const response = { status: 200 } as Response;
		const fetchMock = vi.fn().mockResolvedValueOnce(response).mockRejectedValueOnce(new Error('network failed'));
		vi.stubGlobal('fetch', fetchMock);

		await expect(
			diagnostics.diagnosticFetch('https://lemmy.world/api/v3/post?id=42&auth=secret', { method: 'POST' })
		).resolves.toBe(response);
		await expect(diagnostics.diagnosticFetch('https://lemmy.world/api/v3/post?id=43&jwt=secret')).rejects.toThrow(
			'network failed'
		);
		diagnostics.endFreezeDiagnosticSession('done');
		diagnostics.dumpFreezeDiagnostics();

		const events = storedEvents();
		expect(events.map((event) => event.type)).toEqual([
			'session-start',
			'request-start',
			'request-end',
			'request-start',
			'request-error',
			'session-end'
		]);
		expect(events[2].details).toMatchObject({ status: 200, method: 'POST' });
		expect(JSON.stringify(events)).not.toContain('secret');
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it('keeps saved events available after a module reload', async () => {
		const diagnostics = await loadDiagnostics();
		diagnostics.enableFreezeDiagnostics();
		diagnostics.startFreezeDiagnosticSession('before-reload');
		diagnostics.recordDiagnostic('saved', { value: 7 });
		diagnostics.endFreezeDiagnosticSession('done');
		const before = JSON.parse(diagnostics.dumpFreezeDiagnostics()) as { events: unknown[] };
		diagnostics.disableFreezeDiagnostics();

		vi.resetModules();
		const reloaded = await loadDiagnostics();
		const after = JSON.parse(reloaded.dumpFreezeDiagnostics()) as { events: unknown[] };
		expect(after.events).toEqual(before.events);
		expect(reloaded.summarizeFreezeDiagnostics()).toMatchObject({ total: 3, saved: 1 });
	});

	it('redacts credentials from monitored error messages', async () => {
		const diagnostics = await loadDiagnostics();
		diagnostics.enableFreezeDiagnostics();
		diagnostics.startFreezeDiagnosticSession('privacy');
		const errorRegistration = windowAddEventListener.mock.calls.find(([type]) => type === 'error');
		expect(errorRegistration).toBeDefined();
		const onError = errorRegistration![1] as (event: ErrorEvent) => void;
		onError({
			message: 'failed Bearer secret-token auth=abc',
			filename: 'https://lemmy.world/?jwt=secret',
			lineno: 1
		} as ErrorEvent);
		diagnostics.endFreezeDiagnosticSession('done');

		const dumped = diagnostics.dumpFreezeDiagnostics();
		expect(dumped).toContain('window-error');
		expect(dumped).toContain('Bearer [redacted]');
		expect(dumped).not.toContain('secret-token');
		expect(dumped).not.toContain('auth=abc');
		expect(dumped).not.toContain('jwt=secret');
	});

	it('installs the console API and honors the enable query parameter', async () => {
		window.location.search = '?fedi-diagnostics=1';
		const diagnostics = await loadDiagnostics();
		const cleanup = diagnostics.installFreezeDiagnostics();
		expect(storage.getItem(ENABLE_KEY)).toBe('1');
		expect(window.__fediDiagnostics).toBeDefined();

		diagnostics.startFreezeDiagnosticSession('console');
		diagnostics.recordDiagnostic('from-test');
		const dumped = JSON.parse(window.__fediDiagnostics!.dump()) as { events: Array<{ type: string }> };
		expect(dumped.events.map((event) => event.type)).toContain('from-test');
		expect(window.__fediDiagnostics!.summary()).toMatchObject({ 'from-test': 1 });

		window.__fediDiagnostics!.clear();
		expect(storage.getItem(EVENT_KEY)).toBeNull();
		cleanup();
		expect(window.__fediDiagnostics).toBeUndefined();
	});
});
