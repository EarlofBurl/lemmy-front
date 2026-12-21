import { describe, expect, it, vi } from 'vitest';
import { selectFilterAndNavigate } from './filter-navigation';

describe('selectFilterAndNavigate', () => {
	it('does nothing when the selected filter is clicked again', async () => {
		const update = vi.fn();
		const navigate = vi.fn();

		await expect(selectFilterAndNavigate('All', 'All', update, navigate)).resolves.toBe(false);
		expect(update).not.toHaveBeenCalled();
		expect(navigate).not.toHaveBeenCalled();
	});

	it('updates before navigating so hidden inputs contain the new value', async () => {
		const calls: string[] = [];
		let value = 'All';

		await expect(
			selectFilterAndNavigate(
				'All',
				'Local',
				(next) => {
					value = next;
					calls.push(`update:${value}`);
				},
				() => calls.push(`navigate:${value}`)
			)
		).resolves.toBe(true);
		expect(calls).toEqual(['update:Local', 'navigate:Local']);
	});
});
