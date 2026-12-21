import { describe, expect, it, vi } from 'vitest';
import { PostLifecycleMonitor } from './post-lifecycle';

function deferred<T>() {
	let resolve!: (value: T | PromiseLike<T>) => void;
	let reject!: (reason?: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

describe('PostLifecycleMonitor', () => {
	it('keeps the original session and reports late finishes after destroy', () => {
		const record = vi.fn();
		const monitor = new PostLifecycleMonitor(() => 42, record, 'overlay-session');
		const postRequest = monitor.startRequest('post-get');
		const commentRequest = monitor.startRequest('comments');

		expect(monitor.pendingRequests).toBe(2);
		monitor.destroy();
		monitor.destroy();
		expect(monitor.destroyed).toBe(true);

		monitor.finishRequest(postRequest, { crossPosts: 3 });
		monitor.finishRequest(postRequest);
		expect(monitor.pendingRequests).toBe(1);
		monitor.finishRequest(commentRequest);
		expect(monitor.pendingRequests).toBe(0);

		expect(record.mock.calls.map(([type]) => type)).toEqual([
			'post-request-start',
			'post-request-start',
			'post-destroy',
			'post-request-end',
			'post-request-end'
		]);
		expect(record.mock.calls.every((call) => call[2] === 'overlay-session')).toBe(true);
		expect(record.mock.calls[2][1]).toMatchObject({ postId: 42, pending: 2, destroyed: true });
		expect(record.mock.calls[3][1]).toMatchObject({
			postId: 42,
			kind: 'post-get',
			crossPosts: 3,
			pending: 1,
			destroyed: true
		});
	});

	it('keeps late state updates on the captured session', () => {
		const record = vi.fn();
		const monitor = new PostLifecycleMonitor(() => 42, record, 'overlay-session');
		monitor.destroy();
		monitor.record('post-update-view', { crossPosts: 2 });

		expect(record).toHaveBeenCalledWith(
			'post-update-view',
			expect.objectContaining({ postId: 42, crossPosts: 2, destroyed: true }),
			'overlay-session'
		);
	});

	it('does not record when no diagnostic session was captured', () => {
		const record = vi.fn();
		const monitor = new PostLifecycleMonitor(() => 42, record, undefined);
		const request = monitor.startRequest('post-get');
		monitor.finishRequest(request);
		monitor.destroy();
		expect(record).not.toHaveBeenCalled();
	});
});

describe('PostLifecycleMonitor staleness guards', () => {
	it('discards a getPost response that arrives after the post was closed (close before response)', async () => {
		const record = vi.fn();
		const monitor = new PostLifecycleMonitor(() => 42, record, 'overlay-session');
		const request = monitor.startRequest('post-get');
		const response = deferred<{ crossPosts: number }>();
		const applied: Array<{ crossPosts: number }> = [];

		// mirrors PostPage's onMount: await the response, then apply it to the component
		// state, content store and read state only while the request is still current
		const pending = (async () => {
			const res = await response.promise;
			if (monitor.isCurrent(request)) {
				applied.push(res);
			}
			monitor.finishRequest(request);
		})();

		// the user closes the post before the server responds
		monitor.destroy();
		response.resolve({ crossPosts: 3 });
		await pending;

		expect(applied).toEqual([]);
		expect(monitor.isCurrent(request)).toBe(false);
		// the late finish is still reported on the captured session
		expect(record.mock.calls.map(([type]) => type)).toEqual(['post-request-start', 'post-destroy', 'post-request-end']);
	});

	it('discards the old post response after the page moved on to a new post', async () => {
		let postId = 1;
		const monitor = new PostLifecycleMonitor(() => postId, vi.fn(), 'session');
		const oldRequest = monitor.startRequest('comments');
		const oldResponse = deferred<number[]>();
		const appended: number[][] = [];

		const pending = (async () => {
			const comments = await oldResponse.promise;
			if (monitor.isCurrent(oldRequest)) {
				appended.push(comments);
			}
			monitor.finishRequest(oldRequest);
		})();

		// the component now displays post 2 and resets comments and paging for it
		postId = 2;
		monitor.invalidate();
		const newRequest = monitor.startRequest('comments');

		// the old post's response arrives late and must not be appended
		oldResponse.resolve([1, 2, 3]);
		await pending;

		expect(appended).toEqual([]);
		expect(monitor.isCurrent(oldRequest)).toBe(false);
		// the new post's request is unaffected by the old one finishing late
		expect(monitor.isCurrent(newRequest)).toBe(true);
		expect(monitor.pendingRequests).toBe(1);
	});

	it('treats requests started for a different post as stale even without invalidation', () => {
		let postId = 1;
		const monitor = new PostLifecycleMonitor(() => postId, vi.fn(), undefined);
		const request = monitor.startRequest('post-get');
		expect(monitor.isCurrent(request)).toBe(true);
		postId = 2;
		expect(monitor.isCurrent(request)).toBe(false);
	});

	it('lets only the current request apply results and clear the loading flag when loads overlap', async () => {
		const monitor = new PostLifecycleMonitor(() => 7, vi.fn(), 'session');
		let loadingComments = false;
		const appended: string[] = [];

		// mirrors PostPage's loadComments: the append and the loading-flag reset in the
		// finally block are both guarded by isCurrent
		const runLoad = async (response: Promise<string>) => {
			loadingComments = true;
			const request = monitor.startRequest('comments');
			let current = false;
			try {
				const page = await response;
				current = monitor.isCurrent(request);
				if (current) {
					appended.push(page);
				}
				return current;
			} finally {
				monitor.finishRequest(request);
				if (current) {
					loadingComments = false;
				}
			}
		};

		const oldPage = deferred<string>();
		const newPage = deferred<string>();
		const oldRun = runLoad(oldPage.promise);

		// refresh/sort change: reloadComments invalidates in-flight requests, resets the
		// flag and starts a new load that owns the state now
		monitor.invalidate();
		loadingComments = false;
		const newRun = runLoad(newPage.promise);

		oldPage.resolve('old page');
		expect(await oldRun).toBe(false);
		expect(appended).toEqual([]);
		// the stale request must not clear the new load's loading flag
		expect(loadingComments).toBe(true);

		newPage.resolve('new page');
		expect(await newRun).toBe(true);
		expect(appended).toEqual(['new page']);
		expect(loadingComments).toBe(false);
	});

	it('discards requests when the active account changes', () => {
		let activeProfileId = 'alice';
		const monitor = new PostLifecycleMonitor(
			() => 42,
			vi.fn(),
			'session',
			() => activeProfileId
		);
		const request = monitor.startRequest('post-get');

		expect(monitor.isCurrent(request)).toBe(true);
		activeProfileId = 'bob';
		expect(monitor.isCurrent(request)).toBe(false);
	});

	it('discards a late error response of a stale request', async () => {
		const monitor = new PostLifecycleMonitor(() => 7, vi.fn(), 'session');
		const request = monitor.startRequest('comments');
		const response = deferred<number[]>();
		const result = (async () => {
			try {
				await response.promise;
				return { error: false, stale: !monitor.isCurrent(request) };
			} catch {
				return { error: true, stale: !monitor.isCurrent(request) };
			} finally {
				monitor.finishRequest(request);
			}
		})();

		// comments reset while the page was loading, then the request fails late
		monitor.invalidate();
		response.reject(new Error('rate limited'));
		expect(await result).toEqual({ error: true, stale: true });
	});

	it('invalidates in-flight requests but keeps requests started afterwards current', () => {
		const monitor = new PostLifecycleMonitor(() => 1, vi.fn(), undefined);
		const before = monitor.startRequest('comments');
		monitor.invalidate();
		const after = monitor.startRequest('comments');
		expect(monitor.isCurrent(before)).toBe(false);
		expect(monitor.isCurrent(after)).toBe(true);
		expect(monitor.epoch).toBe(1);
	});

	it('does not consider finished, unknown or post-destroy requests current', () => {
		const monitor = new PostLifecycleMonitor(() => 1, vi.fn(), undefined);
		const request = monitor.startRequest('comments');
		expect(monitor.isCurrent(request)).toBe(true);
		monitor.finishRequest(request);
		expect(monitor.isCurrent(request)).toBe(false);
		expect(monitor.isCurrent(Symbol('foreign'))).toBe(false);

		monitor.destroy();
		const afterDestroy = monitor.startRequest('comments');
		expect(monitor.isCurrent(afterDestroy)).toBe(false);
	});
});
