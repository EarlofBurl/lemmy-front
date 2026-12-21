export type DiagnosticDetails = Record<string, string | number | boolean | null>;

interface DiagnosticEvent {
	t: number;
	session: string;
	type: string;
	details?: DiagnosticDetails;
}

interface FreezeDiagnosticsApi {
	enable: () => void;
	disable: () => void;
	dump: () => string;
	summary: () => Record<string, number>;
	clear: () => void;
}

declare global {
	interface Window {
		__fediDiagnostics?: FreezeDiagnosticsApi;
	}
}

const ENABLE_KEY = 'fedi-front-freeze-diagnostics-enabled';
const EVENT_KEY = 'fedi-front-freeze-diagnostics-v1';
const MAX_EVENTS = 300;
const PERSIST_DELAY_MS = 250;
const SAFE_QUERY_PARAMS = [
	'id',
	'post_id',
	'comment_id',
	'parent_id',
	'page',
	'limit',
	'max_depth',
	'sort',
	'type_'
] as const;

let enabled: boolean | undefined;
let loaded = false;
let events: DiagnosticEvent[] = [];
let activeSession: string | undefined;
let activeSessionReason: string | undefined;
let persistTimer: ReturnType<typeof setTimeout> | undefined;
let monitorCleanup: (() => void) | undefined;

function hasBrowserStorage(): boolean {
	return typeof window !== 'undefined' && typeof localStorage !== 'undefined';
}

function isEnabled(): boolean {
	if (!hasBrowserStorage()) {
		return false;
	}
	if (enabled === undefined) {
		try {
			enabled = localStorage.getItem(ENABLE_KEY) === '1';
		} catch {
			enabled = false;
		}
	}
	return enabled;
}

function isDiagnosticEvent(value: unknown): value is DiagnosticEvent {
	if (!value || typeof value !== 'object') {
		return false;
	}
	const event = value as Partial<DiagnosticEvent>;
	return typeof event.t === 'number' && typeof event.session === 'string' && typeof event.type === 'string';
}

function ensureLoaded(): void {
	if (loaded || !hasBrowserStorage()) {
		return;
	}
	loaded = true;
	try {
		const raw = localStorage.getItem(EVENT_KEY);
		if (!raw) {
			return;
		}
		const parsed = JSON.parse(raw) as { events?: unknown } | unknown[];
		const stored = Array.isArray(parsed) ? parsed : parsed.events;
		if (Array.isArray(stored)) {
			events = stored.filter(isDiagnosticEvent).slice(-MAX_EVENTS);
		}
	} catch {
		// A corrupt or unavailable store must never prevent the app from starting.
	}
}

function persistNow(): void {
	if (persistTimer) {
		clearTimeout(persistTimer);
		persistTimer = undefined;
	}
	ensureLoaded();
	if (!hasBrowserStorage()) {
		return;
	}
	try {
		localStorage.setItem(EVENT_KEY, JSON.stringify({ version: 1, events }));
	} catch {
		// Keep the in-memory buffer when storage is full or unavailable.
	}
}

function schedulePersist(): void {
	if (persistTimer || !hasBrowserStorage()) {
		return;
	}
	persistTimer = setTimeout(() => {
		persistTimer = undefined;
		persistNow();
	}, PERSIST_DELAY_MS);
}

function now(): number {
	return typeof performance === 'undefined' ? Date.now() : performance.now();
}

function numericDetail(details: DiagnosticDetails | undefined, key: string): number | undefined {
	const value = details?.[key];
	return typeof value === 'number' ? value : undefined;
}

export function recordDiagnostic(type: string, details?: DiagnosticDetails, ...sessionArg: [session?: string]): void {
	// An explicitly passed undefined means no session; omitting the argument
	// uses the active session. This avoids the usual default-parameter trap.
	const session = sessionArg.length === 0 ? activeSession : sessionArg[0];
	if (!isEnabled() || !session) {
		return;
	}
	ensureLoaded();
	const last = events[events.length - 1];
	if (type === 'event-loop-lag' && last && last.type === 'event-loop-lag' && last.session === session) {
		// Consecutive lag spikes belong to the same freeze episode: merge them
		// into the existing event so a long freeze cannot flush longtasks or
		// errors out of the capped buffer.
		const previous = last.details ?? {};
		const previousCount = numericDetail(previous, 'count') ?? 1;
		const previousMaxDrift = numericDetail(previous, 'maxDriftMs') ?? numericDetail(previous, 'driftMs') ?? 0;
		const driftMs = numericDetail(details, 'driftMs') ?? 0;
		// Keep last.t as the episode start; details.driftMs still tracks the latest spike.
		last.details = {
			...previous,
			...details,
			count: previousCount + 1,
			maxDriftMs: Math.max(previousMaxDrift, driftMs)
		};
		schedulePersist();
		return;
	}
	const event: DiagnosticEvent = { t: Math.round(now()), session, type, details };
	if (type === 'event-loop-lag') {
		// Seed the merge bookkeeping so every lag event has the same shape.
		const driftMs = numericDetail(details, 'driftMs');
		event.details = { count: 1, ...(driftMs === undefined ? {} : { maxDriftMs: driftMs }), ...details };
	}
	events.push(event);
	if (events.length > MAX_EVENTS) {
		events = events.slice(-MAX_EVENTS);
	}
	schedulePersist();
}

export function getActiveFreezeDiagnosticSession(): string | undefined {
	return activeSession;
}

export function getActiveFreezeDiagnosticSessionReason(): string | undefined {
	return activeSessionReason;
}

/** Route categories avoid logging usernames, community names or other path contents. */
export function diagnosticRouteKind(url: URL | undefined): string {
	if (!url) {
		return 'unknown';
	}
	const segments = url.pathname.split('/').filter(Boolean);
	if (segments[0] === 'instance') {
		return 'instance';
	}
	// App routes are /{instance}/{section}; never classify by names deeper in
	// the path, because users and communities can themselves be named "post".
	const section = segments[1];
	if (section === 'post' || section === 'comment' || section === 'message') {
		return 'post';
	}
	if (section === 'u') {
		return 'profile';
	}
	if (section === 'c') {
		return 'community';
	}
	if (section === 'settings') {
		return 'settings';
	}
	if (section === 'inbox') {
		return 'inbox';
	}
	if (section === 'help' || section === 'about') {
		return section;
	}
	return 'feed';
}

export function measureDiagnostic<T>(
	type: string,
	details: DiagnosticDetails,
	callback: () => T,
	...sessionArg: [session?: string]
): T {
	const session = sessionArg.length === 0 ? activeSession : sessionArg[0];
	if (!isEnabled() || !session) {
		return callback();
	}
	const started = now();
	try {
		return callback();
	} finally {
		recordDiagnostic(type, { ...details, durationMs: Math.round((now() - started) * 100) / 100 }, session);
	}
}

export function startFreezeDiagnosticSession(reason: string, details: DiagnosticDetails = {}): string | undefined {
	if (!isEnabled()) {
		return undefined;
	}
	if (activeSession) {
		endFreezeDiagnosticSession('replaced');
	}
	const session = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
	activeSession = session;
	activeSessionReason = reason;
	recordDiagnostic('session-start', { ...details, reason, wallTime: new Date().toISOString() }, session);
	return session;
}

export function endFreezeDiagnosticSession(reason: string, ...expectedSessionArg: [expectedSession?: string]): void {
	const expectedSession = expectedSessionArg.length === 0 ? activeSession : expectedSessionArg[0];
	if (!activeSession || !expectedSession || activeSession !== expectedSession) {
		return;
	}
	recordDiagnostic('session-end', { reason }, expectedSession);
	activeSession = undefined;
	activeSessionReason = undefined;
	schedulePersist();
}

export function enableFreezeDiagnostics(): void {
	if (!hasBrowserStorage()) {
		return;
	}
	try {
		localStorage.setItem(ENABLE_KEY, '1');
	} catch {
		// The in-memory switch still works for this page.
	}
	enabled = true;
	ensureLoaded();
	startMonitors();
}

export function disableFreezeDiagnostics(): void {
	if (activeSession) {
		recordDiagnostic('session-end', { reason: 'diagnostics-disabled' });
	}
	activeSession = undefined;
	activeSessionReason = undefined;
	enabled = false;
	if (hasBrowserStorage()) {
		try {
			localStorage.setItem(ENABLE_KEY, '0');
		} catch {
			// Ignore unavailable storage.
		}
	}
	stopMonitors();
	schedulePersist();
}

export function clearFreezeDiagnostics(): void {
	events = [];
	loaded = true;
	if (persistTimer) {
		clearTimeout(persistTimer);
		persistTimer = undefined;
	}
	if (hasBrowserStorage()) {
		try {
			localStorage.removeItem(EVENT_KEY);
		} catch {
			// Ignore unavailable storage.
		}
	}
}

export function summarizeFreezeDiagnostics(): Record<string, number> {
	ensureLoaded();
	const summary: Record<string, number> = { total: events.length };
	for (const event of events) {
		summary[event.type] = (summary[event.type] ?? 0) + 1;
	}
	return summary;
}

export function dumpFreezeDiagnostics(): string {
	ensureLoaded();
	persistNow();
	return JSON.stringify(
		{
			version: 1,
			exportedAt: new Date().toISOString(),
			enabled: isEnabled(),
			activeSession: activeSession ?? null,
			events
		},
		null,
		2
	);
}

function inputUrl(input: URL | RequestInfo): string {
	if (typeof input === 'string') {
		return input;
	}
	if (input instanceof URL) {
		return input.href;
	}
	if (typeof Request !== 'undefined' && input instanceof Request) {
		return input.url;
	}
	return String(input);
}

export function sanitizeDiagnosticUrl(input: URL | RequestInfo): string {
	try {
		const base = typeof location === 'undefined' ? 'http://localhost' : location.href;
		const url = new URL(inputUrl(input), base);
		const safe = new URL(url.pathname, url.origin);
		for (const key of SAFE_QUERY_PARAMS) {
			const value = url.searchParams.get(key);
			if (value !== null) {
				safe.searchParams.set(key, value);
			}
		}
		return safe.toString();
	} catch {
		return '[invalid-url]';
	}
}

export async function diagnosticFetch(input: URL | RequestInfo, init?: RequestInit): Promise<Response> {
	// Disabled diagnostics are a direct pass-through, including on the server.
	if (!isEnabled() || !activeSession) {
		return fetch(input, init);
	}
	const url = sanitizeDiagnosticUrl(input);
	const method = init?.method ?? 'GET';
	const started = Date.now();
	recordDiagnostic('request-start', { url, method });
	try {
		const response = await fetch(input, init);
		recordDiagnostic('request-end', { url, method, status: response.status, durationMs: Date.now() - started });
		return response;
	} catch (error) {
		recordDiagnostic('request-error', { url, method, durationMs: Date.now() - started });
		throw error;
	}
}

function sanitizeText(value: string): string {
	return value
		.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
		.replace(/((?:auth|token|jwt)=)[^&\s]+/gi, '$1[redacted]')
		.slice(0, 300);
}

function stopMonitors(): void {
	monitorCleanup?.();
	monitorCleanup = undefined;
}

function startMonitors(): void {
	if (monitorCleanup || !isEnabled() || typeof window === 'undefined') {
		return;
	}
	const cleanups: (() => void)[] = [];

	if (
		typeof PerformanceObserver !== 'undefined' &&
		Array.isArray(PerformanceObserver.supportedEntryTypes) &&
		PerformanceObserver.supportedEntryTypes.includes('longtask')
	) {
		try {
			const observer = new PerformanceObserver((list) => {
				for (const entry of list.getEntries()) {
					recordDiagnostic('longtask', { startTime: entry.startTime, duration: entry.duration });
				}
			});
			observer.observe({ entryTypes: ['longtask'] });
			cleanups.push(() => observer.disconnect());
		} catch {
			// Long-task timing is optional and not available in every browser.
		}
	}

	let expected = now() + PERSIST_DELAY_MS;
	const interval = setInterval(() => {
		const current = now();
		const drift = current - expected;
		expected = current + PERSIST_DELAY_MS;
		// Hidden tabs get throttled timers, so only drift in a visible tab is a
		// freeze signal; otherwise every tab switch would look like a freeze.
		const visibility = typeof document === 'undefined' ? 'unknown' : document.visibilityState;
		if (drift > 500 && visibility === 'visible') {
			recordDiagnostic('event-loop-lag', {
				driftMs: Math.round(drift),
				visibility
			});
		}
	}, PERSIST_DELAY_MS);
	cleanups.push(() => clearInterval(interval));

	const onError = (event: ErrorEvent) => {
		recordDiagnostic('window-error', {
			message: sanitizeText(event.message),
			source: sanitizeText(event.filename || ''),
			line: event.lineno || 0
		});
	};
	const onRejection = (event: PromiseRejectionEvent) => {
		recordDiagnostic('unhandled-rejection', { message: sanitizeText(String(event.reason)) });
	};
	window.addEventListener('error', onError);
	window.addEventListener('unhandledrejection', onRejection);
	cleanups.push(() => {
		window.removeEventListener('error', onError);
		window.removeEventListener('unhandledrejection', onRejection);
	});

	monitorCleanup = () => {
		for (const cleanup of cleanups) {
			cleanup();
		}
	};
}

export function installFreezeDiagnostics(): () => void {
	if (typeof window === 'undefined') {
		return () => undefined;
	}
	ensureLoaded();
	const onPageHide = () => persistNow();
	window.addEventListener('pagehide', onPageHide);
	const api: FreezeDiagnosticsApi = {
		enable: enableFreezeDiagnostics,
		disable: disableFreezeDiagnostics,
		dump: dumpFreezeDiagnostics,
		summary: summarizeFreezeDiagnostics,
		clear: clearFreezeDiagnostics
	};
	window.__fediDiagnostics = api;

	const parameter = new URLSearchParams(window.location.search).get('fedi-diagnostics');
	if (parameter === '1') {
		enableFreezeDiagnostics();
	} else if (parameter === '0') {
		disableFreezeDiagnostics();
	} else if (isEnabled()) {
		startMonitors();
	}

	return () => {
		window.removeEventListener('pagehide', onPageHide);
		stopMonitors();
		if (window.__fediDiagnostics === api) {
			delete window.__fediDiagnostics;
		}
	};
}
