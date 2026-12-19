import type { InstanceSoftwareProfile } from './types';

const PROBE_TIMEOUT_MS = 8000;
const MEMORY_CACHE_TTL_MS = 60_000;

interface ProbeResult {
	status: number;
	data?: unknown;
	error?: string;
}

interface CacheEntry {
	expiresAt: number;
	promise: Promise<InstanceSoftwareProfile>;
}

const detectionCache = new Map<string, CacheEntry>();

export class SoftwareDetectionError extends Error {
	constructor(
		baseUrl: string,
		public readonly probes: Readonly<Record<string, ProbeResult>>
	) {
		const summary = Object.entries(probes)
			.map(([path, probe]) => `${path}: ${probe.error ?? `HTTP ${probe.status}`}`)
			.join('; ');
		super(`Could not identify the server software at ${baseUrl} (${summary})`);
		this.name = 'SoftwareDetectionError';
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function versionOf(data: unknown): string | undefined {
	if (!isRecord(data) || typeof data.version !== 'string' || !data.version) {
		return undefined;
	}
	return data.version;
}

function isAlphaSite(data: unknown): boolean {
	if (!isRecord(data) || !isRecord(data.site)) {
		return false;
	}
	return (
		typeof data.site.name === 'string' && typeof data.site.actor_id === 'string' && typeof versionOf(data) === 'string'
	);
}

function isLemmySite(data: unknown): boolean {
	if (!isRecord(data) || !isRecord(data.site_view) || !isRecord(data.site_view.site)) {
		return false;
	}
	return typeof data.site_view.site.name === 'string' && typeof versionOf(data) === 'string';
}

async function probe(url: string): Promise<ProbeResult> {
	try {
		const response = await fetch(url, {
			headers: { Accept: 'application/json' },
			signal: AbortSignal.timeout(PROBE_TIMEOUT_MS)
		});
		const text = await response.text();
		let data: unknown;
		try {
			data = text ? JSON.parse(text) : undefined;
		} catch {
			return { status: response.status, error: 'non-JSON response' };
		}
		return { status: response.status, data };
	} catch (error) {
		return { status: 0, error: error instanceof Error ? error.message : String(error) };
	}
}

function normalizeBaseUrl(baseUrl: string): string {
	const url = new URL(baseUrl);
	if (url.protocol !== 'https:' && url.protocol !== 'http:') {
		throw new Error(`Unsupported instance protocol: ${url.protocol}`);
	}
	// URL normalizes protocol/host casing and default ports. Keep path casing,
	// but remove trailing slashes so cache keys match normalizeHost().
	return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`;
}

async function detect(baseUrl: string): Promise<InstanceSoftwareProfile> {
	// Probe alpha and v3 concurrently. PieFed also answers /api/v3/site, so
	// a valid alpha response must always win over the compatibility endpoint.
	const [alpha, v3] = await Promise.all([probe(`${baseUrl}/api/alpha/site`), probe(`${baseUrl}/api/v3/site`)]);
	const detectedAt = Date.now();

	if (alpha.status >= 200 && alpha.status < 300 && isAlphaSite(alpha.data)) {
		return {
			software: 'piefed',
			api: 'piefed-alpha',
			version: versionOf(alpha.data) ?? '',
			detectedAt
		};
	}

	const alphaClearlyAbsent = alpha.status === 400 || alpha.status === 404 || alpha.status === 405;
	const alphaInvalidSuccess = alpha.status >= 200 && alpha.status < 300 && !isAlphaSite(alpha.data);
	if (v3.status >= 200 && v3.status < 300 && isLemmySite(v3.data)) {
		// Preserve the pre-preview behavior for existing Lemmy users even when
		// bot protection/rate limiting makes the alpha probe inconclusive. The
		// fallback is explicit and visible instead of becoming a hard lockout.
		const warning =
			alphaClearlyAbsent || alphaInvalidSuccess
				? undefined
				: `The PieFed Alpha probe was inconclusive (${
						alpha.error ?? `HTTP ${alpha.status}`
				  }); using the validated Lemmy v3 site response. Retry login to detect again.`;
		return {
			software: 'lemmy',
			api: 'lemmy-v3',
			version: versionOf(v3.data) ?? '',
			detectedAt,
			warning
		};
	}

	const v4 = await probe(`${baseUrl}/api/v4/site`);
	if (v4.status >= 200 && v4.status < 300 && isLemmySite(v4.data)) {
		return {
			software: 'lemmy',
			api: 'lemmy-v4',
			version: versionOf(v4.data) ?? '',
			detectedAt
		};
	}

	throw new SoftwareDetectionError(baseUrl, {
		'/api/alpha/site': alpha,
		'/api/v3/site': v3,
		'/api/v4/site': v4
	});
}

/** Detect and validate an instance, with a short in-memory request cache. */
export async function detectInstanceSoftware(
	baseUrl: string,
	{ force = false }: { force?: boolean } = {}
): Promise<InstanceSoftwareProfile> {
	const base = normalizeBaseUrl(baseUrl);
	const cached = detectionCache.get(base);
	if (!force && cached && cached.expiresAt > Date.now()) {
		return cached.promise;
	}

	const promise = detect(base);
	detectionCache.set(base, { promise, expiresAt: Date.now() + MEMORY_CACHE_TTL_MS });
	try {
		return await promise;
	} catch (error) {
		if (detectionCache.get(base)?.promise === promise) {
			detectionCache.delete(base);
		}
		throw error;
	}
}

export function clearDetectionCache(baseUrl?: string): void {
	if (baseUrl) {
		detectionCache.delete(normalizeBaseUrl(baseUrl));
	} else {
		detectionCache.clear();
	}
}
