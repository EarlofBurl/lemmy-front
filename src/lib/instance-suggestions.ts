// instance suggestions for the instance picker, fetched from the
// lemmyverse.net crawler data (daily updated instance list with usage
// stats, served with permissive CORS so we can fetch it from the client
// in both the web app and the desktop build)
export interface InstanceSuggestion {
	// instance host, e.g. "lemmy.world"
	url: string;
	// display name, e.g. "Lemmy.World"
	name: string;
	// total user count, used for sorting by popularity
	users: number;
}

const SUGGESTIONS_URL = 'https://data.lemmyverse.net/data/instance.full.json';

let suggestionsPromise: Promise<InstanceSuggestion[]> | null = null;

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

// maps the lemmyverse.net instance data to the shape used by the
// instance picker, dropping unusable entries and sorting by popularity
export function mapLemmyverseInstances(instances: LemmyverseInstance[]): InstanceSuggestion[] {
	return (
		instances
			.filter((instance) => !instance.private && !instance.isSuspicious)
			.map((instance) => ({
				url: (instance.baseurl || instance.url || '').replace(/^https?:\/\//, '').replace(/\/+$/, ''),
				name: instance.name || '',
				users: instance.usage?.users?.total ?? instance.counts?.users ?? 0
			}))
			// skip entries without a usable host
			.filter((instance) => instance.url.includes('.'))
			.sort((a, b) => b.users - a.users)
	);
}

export function getInstanceSuggestions(): Promise<InstanceSuggestion[]> {
	if (!suggestionsPromise) {
		suggestionsPromise = fetch(SUGGESTIONS_URL)
			.then((res) => {
				if (!res.ok) {
					throw new Error(`failed to load instance list: ${res.status}`);
				}
				return res.json() as Promise<LemmyverseInstance[]>;
			})
			.then(mapLemmyverseInstances)
			.catch((e) => {
				// let the next attempt (or the next page load) try again
				suggestionsPromise = null;
				console.error(e);
				return [] as InstanceSuggestion[];
			});
	}
	return suggestionsPromise;
}
