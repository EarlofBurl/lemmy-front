/** Serializes asynchronous work per key while allowing different keys to run independently. */
export class KeyedTaskQueue<Key> {
	private tails = new Map<Key, Promise<void>>();

	run(key: Key, task: () => Promise<void>): Promise<void> {
		const previous = this.tails.get(key) ?? Promise.resolve(),
			next = previous.catch(() => {}).then(task);
		this.tails.set(key, next);
		const cleanup = () => {
			if (this.tails.get(key) === next) {
				this.tails.delete(key);
			}
		};
		void next.then(cleanup, cleanup);
		return next;
	}
}
