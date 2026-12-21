import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PollController, type PollSchedule } from './poll-controller';

const schedule = (callback: () => void, intervalMS = 1000): PollSchedule[] => [{ intervalMS, callback }];

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('PollController', () => {
	it('deduplicates unchanged state and replaces intervals on account or client changes', () => {
		const controller = new PollController<string>(),
			aliceClient = {},
			bobClient = {},
			alicePoll = vi.fn(),
			bobPoll = vi.fn(),
			bobClientPoll = vi.fn();

		expect(controller.sync('alice', aliceClient, true, schedule(alicePoll))).toBe('identity');
		expect(controller.sync('alice', aliceClient, true, schedule(alicePoll))).toBe('unchanged');
		vi.advanceTimersByTime(1000);
		expect(alicePoll).toHaveBeenCalledTimes(1);

		expect(controller.sync('bob', aliceClient, true, schedule(bobPoll))).toBe('identity');
		vi.advanceTimersByTime(1000);
		expect(alicePoll).toHaveBeenCalledTimes(1);
		expect(bobPoll).toHaveBeenCalledTimes(1);

		expect(controller.sync('bob', bobClient, true, schedule(bobClientPoll))).toBe('client');
		vi.advanceTimersByTime(1000);
		expect(bobPoll).toHaveBeenCalledTimes(1);
		expect(bobClientPoll).toHaveBeenCalledTimes(1);
	});

	it('starts after a guest state and clears intervals on logout and destroy', () => {
		const controller = new PollController<string>(),
			client = {},
			callback = vi.fn();

		expect(controller.sync('guest', client, false, schedule(callback))).toBe('identity');
		vi.advanceTimersByTime(2000);
		expect(callback).not.toHaveBeenCalled();

		expect(controller.sync('alice', client, true, schedule(callback))).toBe('identity');
		vi.advanceTimersByTime(1000);
		expect(callback).toHaveBeenCalledTimes(1);

		expect(controller.sync('guest', client, false, schedule(callback))).toBe('identity');
		vi.advanceTimersByTime(2000);
		expect(callback).toHaveBeenCalledTimes(1);

		controller.sync('alice', client, true, schedule(callback));
		controller.destroy();
		vi.advanceTimersByTime(2000);
		expect(callback).toHaveBeenCalledTimes(1);
	});

	it('replaces every schedule as one group', () => {
		const controller = new PollController<string>(),
			client = {},
			first = vi.fn(),
			second = vi.fn(),
			replacement = vi.fn(),
			initialSchedules = [...schedule(first), ...schedule(second, 2000)];

		controller.sync('alice', client, true, initialSchedules);
		vi.advanceTimersByTime(2000);
		expect(first).toHaveBeenCalledTimes(2);
		expect(second).toHaveBeenCalledTimes(1);

		controller.sync('bob', client, true, schedule(replacement));
		vi.advanceTimersByTime(2000);
		expect(first).toHaveBeenCalledTimes(2);
		expect(second).toHaveBeenCalledTimes(1);
		expect(replacement).toHaveBeenCalledTimes(2);
	});
});
