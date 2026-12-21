import { describe, expect, it } from 'vitest';
import { KeyedTaskQueue } from './keyed-task-queue';

async function flushPromises(): Promise<void> {
	await Promise.resolve();
	await Promise.resolve();
	await Promise.resolve();
}

describe('KeyedTaskQueue', () => {
	it('serializes one key without blocking other keys', async () => {
		const queue = new KeyedTaskQueue<string>(),
			order: string[] = [];
		let release!: () => void;
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});

		const first = queue.run('a', async () => {
			order.push('a-start');
			await gate;
			order.push('a-end');
		});
		const second = queue.run('a', async () => {
			order.push('a-second');
		});
		const other = queue.run('b', async () => {
			order.push('b');
		});
		await flushPromises();
		expect(order).toEqual(['a-start', 'b']);

		release();
		await Promise.all([first, second, other]);
		expect(order).toEqual(['a-start', 'b', 'a-end', 'a-second']);
	});

	it('continues with the next task after a rejection', async () => {
		const queue = new KeyedTaskQueue<string>();
		await expect(
			queue.run('a', async () => {
				throw new Error('failed');
			})
		).rejects.toThrow('failed');
		await expect(queue.run('a', async () => {})).resolves.toBeUndefined();
	});
});
