export interface PollSchedule {
	intervalMS: number;
	callback: () => void;
}

export type PollSyncResult = 'unchanged' | 'identity' | 'client';

/** Owns a set of intervals and replaces them only when the polling identity changes. */
export class PollController<Key> {
	private intervals: ReturnType<typeof setInterval>[] = [];
	private initialized = false;
	private key: Key | undefined;
	private client: unknown;
	private active = false;

	sync(key: Key, client: unknown, active: boolean, schedules: PollSchedule[]): PollSyncResult {
		const identityChanged = !this.initialized || this.key !== key || this.active !== active;
		if (this.initialized && !identityChanged && this.client === client) {
			return 'unchanged';
		}
		this.initialized = true;
		this.key = key;
		this.client = client;
		this.active = active;
		this.clearIntervals();
		if (active) {
			this.intervals = schedules.map(({ intervalMS, callback }) => setInterval(callback, intervalMS));
		}
		return identityChanged ? 'identity' : 'client';
	}

	destroy(): void {
		this.clearIntervals();
		this.initialized = false;
		this.key = undefined;
		this.client = undefined;
		this.active = false;
	}

	private clearIntervals(): void {
		this.intervals.forEach(clearInterval);
		this.intervals = [];
	}
}
