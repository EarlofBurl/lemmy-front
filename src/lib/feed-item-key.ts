/** Post and comment IDs are independent sequences and must not share a dedup key. */
export function feedItemKey(type: string, id: number): string {
	return `${type}:${id}`;
}
