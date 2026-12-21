import { tick } from 'svelte';

/** Update a filter only after its hidden input has rendered, then navigate. */
export async function selectFilterAndNavigate(
	currentValue: string,
	nextValue: string,
	update: (value: string) => void,
	navigate: () => void
): Promise<boolean> {
	if (currentValue === nextValue) {
		return false;
	}

	update(nextValue);
	await tick();
	navigate();
	return true;
}
