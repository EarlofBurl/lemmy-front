import { describe, expect, it, vi } from 'vitest';
import { PostLifecycleMonitor } from './post-lifecycle';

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
