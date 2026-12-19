// Instance suggestions for the login picker. Lemmy instances come from the
// daily lemmyverse.net crawler export; PieFed instances come from PieFed's own
// instance-chooser API. Both sources permit browser/desktop CORS requests.
export type InstanceSoftware = 'lemmy' | 'piefed';

export interface InstanceSuggestion {
	// instance host, e.g. lemmy.world or piefed.social
	url: string;
	// display name, e.g. Lemmy.World or PieFed.World
	name: string;
	// Sort weight and displayed count. The count type matters: lemmyverse
	// reports total users, while PieFed's chooser reports monthly active users.
	users: number;
	userCountType: 'total' | 'monthly';
	software: InstanceSoftware;
}

const SUGGESTIONS_URL = 'https://data.lemmyverse.net/data/instance.full.json';
const PIEFED_SUGGESTIONS_URL = 'https://piefed.social/api/alpha/site/instance_chooser_search';

interface LemmyverseInstance {
	baseurl?: string;
	url?: string;
	name?: string;
	private?: boolean;
	isSuspicious?: boolean;
	usage?: {
		users?: {
			total?: number;
		};
	};
	counts?: {
		users?: number;
	};
}

export interface PiefedChooserInstance {
	domain?: string;
	name?: string;
	mau?: number;
}

const PARTIAL_SUGGESTIONS_RETRY_MS = 60_000;
const EMPTY_SUGGESTIONS_RETRY_MS = 10_000;

let suggestionsPromise: Promise<InstanceSuggestion[]> | null = null;
let suggestionsExpiresAt = 0;

function normalizeHost(value: string): string {
	try {
		const trimmed = value.trim();
		const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
		return url.host.toLowerCase();
	} catch {
		return '';
	}
}

function usableHost(host: string): boolean {
	return host.includes('.') && !host.startsWith('.') && !host.endsWith('.');
}

function byPopularity(a: InstanceSuggestion, b: InstanceSuggestion): number {
	return b.users - a.users || a.url.localeCompare(b.url);
}

// maps the lemmyverse.net instance data, dropping unusable entries and sorting
// by total users
export function mapLemmyverseInstances(instances: LemmyverseInstance[]): InstanceSuggestion[] {
	return instances
		.filter((instance) => !instance.private && !instance.isSuspicious)
		.map((instance) => {
			const url = normalizeHost(instance.baseurl || instance.url || '');
			return {
				url,
				name: instance.name || url,
				users: instance.usage?.users?.total ?? instance.counts?.users ?? 0,
				userCountType: 'total' as const,
				software: 'lemmy' as const
			};
		})
		.filter((instance) => usableHost(instance.url))
		.sort(byPopularity);
}

// Maps PieFed's instance-chooser results. The API already limits results to
// instances accepting open registrations or applications.
export function mapPiefedChooserInstances(instances: PiefedChooserInstance[]): InstanceSuggestion[] {
	return instances
		.map((instance) => {
			const url = normalizeHost(instance.domain || '');
			return {
				url,
				name: instance.name || url,
				users: Number.isFinite(instance.mau) ? Math.max(0, instance.mau ?? 0) : 0,
				userCountType: 'monthly' as const,
				software: 'piefed' as const
			};
		})
		.filter((instance) => usableHost(instance.url))
		.sort(byPopularity);
}

/** Merge both directories, preferring the explicit PieFed entry on duplicate hosts. */
export function mergeInstanceSuggestions(...groups: InstanceSuggestion[][]): InstanceSuggestion[] {
	const byHost = new Map<string, InstanceSuggestion>();
	for (const suggestion of groups.flat()) {
		const url = normalizeHost(suggestion.url);
		if (!usableHost(url)) {
			continue;
		}
		const normalized = { ...suggestion, url };
		const existing = byHost.get(url);
		if (!existing || (normalized.software === 'piefed' && existing.software !== 'piefed')) {
			byHost.set(url, normalized);
		}
	}
	// Total users and MAU are not comparable. Rank within each backend and
	// interleave the groups so both directories stay visible near the top.
	const unique = [...byHost.values()];
	const lemmy = unique.filter((suggestion) => suggestion.software === 'lemmy').sort(byPopularity);
	const piefed = unique.filter((suggestion) => suggestion.software === 'piefed').sort(byPopularity);
	const merged: InstanceSuggestion[] = [];
	for (let index = 0; index < Math.max(lemmy.length, piefed.length); index++) {
		if (lemmy[index]) merged.push(lemmy[index]);
		if (piefed[index]) merged.push(piefed[index]);
	}
	return merged;
}

async function fetchJson(url: string): Promise<unknown> {
	const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
	if (!response.ok) {
		throw new Error(`failed to load instance list: ${response.status}`);
	}
	return response.json();
}

export function getInstanceSuggestions(): Promise<InstanceSuggestion[]> {
	if (!suggestionsPromise || Date.now() >= suggestionsExpiresAt) {
		// Infinite while pending and after a complete success; partial results
		// get a short retry window so one failed directory can recover.
		suggestionsExpiresAt = Number.POSITIVE_INFINITY;

		// A failure in one directory must not hide the other backend's instances.
		const lemmy = fetchJson(SUGGESTIONS_URL)
			.then((data) => ({ instances: mapLemmyverseInstances(data as LemmyverseInstance[]), failed: false }))
			.catch((error) => {
				console.error('Could not load Lemmy instance suggestions:', error);
				return { instances: [], failed: true };
			});
		const piefed = fetchJson(PIEFED_SUGGESTIONS_URL)
			.then((data) => {
				const response = data as { result?: PiefedChooserInstance[] };
				const instances = mapPiefedChooserInstances(Array.isArray(response.result) ? response.result : []);
				return { instances, failed: false };
			})
			.catch((error) => {
				console.error('Could not load PieFed instance suggestions:', error);
				return { instances: [], failed: true };
			});

		suggestionsPromise = Promise.all([lemmy, piefed])
			.then(([lemmyResult, piefedResult]) => {
				const merged = mergeInstanceSuggestions(lemmyResult.instances, piefedResult.instances);
				const partial = lemmyResult.failed || piefedResult.failed;
				suggestionsExpiresAt = merged.length
					? partial
						? Date.now() + PARTIAL_SUGGESTIONS_RETRY_MS
						: Number.POSITIVE_INFINITY
					: Date.now() + EMPTY_SUGGESTIONS_RETRY_MS;
				return merged;
			})
			.catch((error) => {
				suggestionsExpiresAt = Date.now() + EMPTY_SUGGESTIONS_RETRY_MS;
				console.error('Could not merge instance suggestions:', error);
				return [];
			});
	}
	return suggestionsPromise;
}
