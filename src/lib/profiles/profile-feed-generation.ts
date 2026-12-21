/*
 * Generation guard for async profile feed loads.
 *
 * Every refresh, data change or destroy bumps the generation. A load captures
 * the route (pathname + query) and the generation before awaiting the loader,
 * and may only apply its result when all three still match, so a late response
 * can never overwrite the state of a newer feed.
 */

export interface ProfileRouteLocation {
	pathname: string;
	query: string;
}

export interface ProfileLoadCursor extends ProfileRouteLocation {
	generation: number;
}

export function createProfileFeedGeneration() {
	let generation = 0;

	return {
		// call on refresh, data change and destroy to invalidate in-flight loads
		bump(): number {
			return ++generation;
		},
		current(): number {
			return generation;
		},
		// snapshot the route + generation before starting an async load
		capture(location: ProfileRouteLocation): ProfileLoadCursor {
			return { pathname: location.pathname, query: location.query, generation };
		},
		// a result may only be applied while generation, pathname and query all still match
		isCurrent(cursor: ProfileLoadCursor, location: ProfileRouteLocation): boolean {
			return (
				cursor.generation === generation && cursor.pathname === location.pathname && cursor.query === location.query
			);
		}
	};
}

export type ProfileFeedGeneration = ReturnType<typeof createProfileFeedGeneration>;
