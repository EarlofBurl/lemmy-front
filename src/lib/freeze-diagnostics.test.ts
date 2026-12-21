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
	return raw
		? (JSON.parse(raw) as { events: Array<{ type: string; session: string; details?: Record<string, unknown> }> })
				.events
		: [];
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

	it('classifies routes without retaining usernames, communities or post paths', async () => {
		const { diagnosticRouteKind } = await loadDiagnostics();
		expect(diagnosticRouteKind(new URL('https://fedi.front/lemmy.world/u/private-name'))).toBe('profile');
		expect(diagnosticRouteKind(new URL('https://fedi.front/lemmy.world/c/private-community'))).toBe('community');
		expect(diagnosticRouteKind(new URL('https://fedi.front/lemmy.world/c/post'))).toBe('community');
		expect(diagnosticRouteKind(new URL('https://fedi.front/lemmy.world/u/post'))).toBe('profile');
		expect(diagnosticRouteKind(new URL('https://fedi.front/lemmy.world/post/42'))).toBe('post');
		expect(diagnosticRouteKind(new URL('https://fedi.front/lemmy.world/inbox'))).toBe('inbox');
		expect(diagnosticRouteKind(new URL('https://fedi.front/lemmy.world/settings'))).toBe('settings');
		expect(diagnosticRouteKind(new URL('https://fedi.front/lemmy.world/help'))).toBe('help');
		expect(diagnosticRouteKind(new URL('https://fedi.front/lemmy.world/about'))).toBe('about');
		expect(diagnosticRouteKind(new URL('https://fedi.front/instance'))).toBe('instance');
		expect(diagnosticRouteKind(new URL('https://fedi.front/lemmy.world'))).toBe('feed');
		expect(diagnosticRouteKind(undefined)).toBe('unknown');
	});

	it('keeps late events on their original session and ignores a stale session close', async () => {
		const diagnostics = await loadDiagnostics();
		diagnostics.enableFreezeDiagnostics();
		const first = diagnostics.startFreezeDiagnosticSession('first')!;
		const second = diagnostics.startFreezeDiagnosticSession('second')!;

		expect(first).not.toBe(second);
		expect(diagnostics.getActiveFreezeDiagnosticSession()).toBe(second);
		expect(diagnostics.getActiveFreezeDiagnosticSessionReason()).toBe('second');
		diagnostics.recordDiagnostic('explicit-no-session', { value: 0 }, undefined);
		diagnostics.endFreezeDiagnosticSession('undefined-close', undefined);
		expect(diagnostics.getActiveFreezeDiagnosticSession()).toBe(second);
		expect(diagnostics.getActiveFreezeDiagnosticSessionReason()).toBe('second');
		diagnostics.recordDiagnostic('late-first', { value: 1 }, first);
		diagnostics.endFreezeDiagnosticSession('stale-close', first);
		expect(diagnostics.getActiveFreezeDiagnosticSession()).toBe(second);
		diagnostics.recordDiagnostic('current-second');
		diagnostics.endFreezeDiagnosticSession('done', second);

		const dumped = JSON.parse(diagnostics.dumpFreezeDiagnostics()) as {
			activeSession: string | null;
			events: Array<{ type: string; session: string }>;
		};
		expect(dumped.events.find((event) => event.type === 'explicit-no-session')).toBeUndefined();
		expect(dumped.events.find((event) => event.type === 'late-first')?.session).toBe(first);
		expect(dumped.events.find((event) => event.type === 'current-second')?.session).toBe(second);
		expect(dumped.events.at(-1)).toMatchObject({ type: 'session-end', session: second });
		expect(dumped.events.filter((event) => event.type === 'session-end' && event.session === second)).toHaveLength(1);
		expect(dumped.activeSession).toBeNull();
		expect(diagnostics.getActiveFreezeDiagnosticSessionReason()).toBeUndefined();
	});

	it('measures reactive work against an explicit session and returns the original result', async () => {
		const diagnostics = await loadDiagnostics();
		diagnostics.enableFreezeDiagnostics();
		const session = diagnostics.startFreezeDiagnosticSession('profile')!;
		const callback = vi.fn(() => 42);

		expect(diagnostics.measureDiagnostic('profile-vibe', { items: 3 }, callback, session)).toBe(42);
		expect(callback).toHaveBeenCalledOnce();
		const withoutSession = vi.fn(() => 7);
		expect(diagnostics.measureDiagnostic('not-recorded', {}, withoutSession, undefined)).toBe(7);
		expect(withoutSession).toHaveBeenCalledOnce();
		diagnostics.endFreezeDiagnosticSession('done', session);

		const dumped = JSON.parse(diagnostics.dumpFreezeDiagnostics()) as {
			events: Array<{ type: string; session: string; details?: Record<string, unknown> }>;
		};
		expect(dumped.events.find((event) => event.type === 'not-recorded')).toBeUndefined();
		const measured = dumped.events.find((event) => event.type === 'profile-vibe');
		expect(measured?.session).toBe(session);
		expect(measured?.details).toMatchObject({ items: 3, durationMs: expect.any(Number) });
	});

	it('only records event-loop drift while the tab is visible', async () => {
		let nowValue = 1000;
		const documentStub = { visibilityState: 'hidden' };
		const diagnostics = await loadDiagnostics();
		vi.useFakeTimers();
		// Fake timers do not fake performance by default; drive the drift clock manually.
		vi.stubGlobal('performance', { now: () => nowValue });
		vi.stubGlobal('document', documentStub);
		diagnostics.enableFreezeDiagnostics();
		diagnostics.startFreezeDiagnosticSession('visibility');

		// Hidden tabs get throttled timers; that drift is not a freeze signal.
		nowValue += 1000;
		await vi.advanceTimersByTimeAsync(250);
		nowValue += 1000;
		await vi.advanceTimersByTimeAsync(250);

		const hiddenDump = JSON.parse(diagnostics.dumpFreezeDiagnostics()) as { events: Array<{ type: string }> };
		expect(hiddenDump.events.map((event) => event.type)).toEqual(['session-start']);

		documentStub.visibilityState = 'visible';
		nowValue += 1000;
		await vi.advanceTimersByTimeAsync(250);
		diagnostics.endFreezeDiagnosticSession('done');

		const dumped = JSON.parse(diagnostics.dumpFreezeDiagnostics()) as {
			events: Array<{ type: string; details?: Record<string, unknown> }>;
		};
		expect(dumped.events.map((event) => event.type)).toEqual(['session-start', 'event-loop-lag', 'session-end']);
		expect(dumped.events[1].details).toMatchObject({ visibility: 'visible', driftMs: 750, count: 1 });
	});

	it('deduplicates consecutive lag events so longtasks and errors are not displaced', async () => {
		let nowValue = 0;
		const documentStub = { visibilityState: 'visible' };
		const diagnostics = await loadDiagnostics();
		vi.useFakeTimers();
		vi.stubGlobal('performance', { now: () => nowValue });
		vi.stubGlobal('document', documentStub);
		diagnostics.enableFreezeDiagnostics();
		diagnostics.startFreezeDiagnosticSession('dedup');

		// Ten consecutive lag spikes collapse into a single event.
		for (let index = 0; index < 10; index++) {
			nowValue += 1000;
			await vi.advanceTimersByTimeAsync(250);
		}
		// An intervening longtask is kept and starts a new lag episode.
		diagnostics.recordDiagnostic('longtask', { duration: 120 });
		nowValue += 1000;
		await vi.advanceTimersByTimeAsync(250);
		nowValue += 1000;
		await vi.advanceTimersByTimeAsync(250);
		diagnostics.endFreezeDiagnosticSession('done');

		const dumped = JSON.parse(diagnostics.dumpFreezeDiagnostics()) as {
			events: Array<{ t: number; type: string; details?: Record<string, unknown> }>;
		};
		expect(dumped.events.map((event) => event.type)).toEqual([
			'session-start',
			'event-loop-lag',
			'longtask',
			'event-loop-lag',
			'session-end'
		]);
		expect(dumped.events[1].t).toBeLessThan(dumped.events[2].t);
		expect(dumped.events[1].details).toMatchObject({ count: 10, driftMs: 750, maxDriftMs: 750 });
		expect(dumped.events[3].details).toMatchObject({ count: 2, driftMs: 750, maxDriftMs: 750 });
	});

	it('a long freeze cannot flush longtasks or errors out of the capped buffer', async () => {
		let nowValue = 0;
		const documentStub = { visibilityState: 'visible' };
		const diagnostics = await loadDiagnostics();
		vi.useFakeTimers();
		vi.stubGlobal('performance', { now: () => nowValue });
		vi.stubGlobal('document', documentStub);
		diagnostics.enableFreezeDiagnostics();
		diagnostics.startFreezeDiagnosticSession('long-freeze');

		// More spikes than the 300-event buffer capacity, yet they merge into one event.
		for (let index = 0; index < 350; index++) {
			nowValue += 1000;
			await vi.advanceTimersByTimeAsync(250);
		}
		diagnostics.recordDiagnostic('longtask', { duration: 120 });
		diagnostics.recordDiagnostic('window-error', { message: 'boom' });
		diagnostics.endFreezeDiagnosticSession('done');

		const dumped = JSON.parse(diagnostics.dumpFreezeDiagnostics()) as {
			events: Array<{ type: string; details?: Record<string, unknown> }>;
		};
		expect(dumped.events.map((event) => event.type)).toEqual([
			'session-start',
			'event-loop-lag',
			'longtask',
			'window-error',
			'session-end'
		]);
		expect(dumped.events[1].details).toMatchObject({ count: 350, maxDriftMs: 750 });
	});
});
