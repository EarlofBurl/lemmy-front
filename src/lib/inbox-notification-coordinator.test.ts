import { beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import type { LemmyHttp } from 'lemmy-js-client';
import { InboxNotificationCoordinator, type InboxNotificationUpdate } from './inbox-notification-coordinator';
import {
	addNotification,
	inboxBaselineStore,
	notificationAccountScope,
	notificationList,
	updateInboxBaseline,
	type UnreadNotificationResult
} from './notifications';

const instance = 'lemmy.world';
const username = 'alice';
const client = {} as LemmyHttp;

function makeUpdate(total: number, overrides: Partial<InboxNotificationUpdate> = {}): InboxNotificationUpdate {
	return {
		client,
		instance,
		username,
		counts: { replies: total, mentions: 0, pms: 0 },
		total,
		osNotificationsEnabled: true,
		isCurrent: () => true,
		notificationsEnabled: () => true,
		...overrides
	};
}

function notificationBaseline(user = username): number | undefined {
	const stored = get(inboxBaselineStore);
	if (!stored || !('version' in stored)) {
		return undefined;
	}
	return stored.notificationTotals?.[notificationAccountScope(instance, user)];
}

async function flushPromises(rounds = 10): Promise<void> {
	for (let i = 0; i < rounds; i++) {
		await Promise.resolve();
	}
}

beforeEach(() => {
	inboxBaselineStore.set(null);
	notificationList.set([]);
});

describe('InboxNotificationCoordinator', () => {
	it('reads the baseline after the previous same-account send has committed', async () => {
		updateInboxBaseline(instance, username, 5, 'notification');
		let release!: (result: UnreadNotificationResult) => void;
		const notify = vi
			.fn()
			.mockImplementationOnce(
				() =>
					new Promise<UnreadNotificationResult>((resolve) => {
						release = resolve;
					})
			)
			.mockResolvedValue('sent');
		const coordinator = new InboxNotificationCoordinator();

		const first = coordinator.run(makeUpdate(6), notify);
		await flushPromises();
		expect(notify).toHaveBeenCalledTimes(1);
		const second = coordinator.run(makeUpdate(6), notify);
		await flushPromises();
		expect(notify).toHaveBeenCalledTimes(1);

		release('sent');
		await Promise.all([first, second]);
		expect(notify).toHaveBeenCalledTimes(1);
		expect(notificationBaseline()).toBe(6);
	});

	it('commits totals in queue order without an older total overwriting a newer one', async () => {
		updateInboxBaseline(instance, username, 5, 'notification');
		let release!: (result: UnreadNotificationResult) => void;
		const notify = vi
			.fn()
			.mockImplementationOnce(
				() =>
					new Promise<UnreadNotificationResult>((resolve) => {
						release = resolve;
					})
			)
			.mockResolvedValue('sent');
		const coordinator = new InboxNotificationCoordinator();

		const first = coordinator.run(makeUpdate(6), notify);
		await flushPromises();
		const second = coordinator.run(makeUpdate(7), notify);
		release('sent');
		await first;
		await flushPromises();
		expect(notify).toHaveBeenCalledTimes(2);
		await second;
		expect(notificationBaseline()).toBe(7);
	});

	it.each([
		{ result: 'sent' as UnreadNotificationResult, currentAfter: false, expected: 6 },
		{ result: 'unavailable' as UnreadNotificationResult, currentAfter: false, expected: 5 },
		{ result: 'unavailable' as UnreadNotificationResult, currentAfter: true, expected: 6 },
		{ result: 'stale' as UnreadNotificationResult, currentAfter: true, expected: 5 }
	])(
		'handles $result with currentAfter=$currentAfter without an incorrect commit',
		async ({ result, currentAfter, expected }) => {
			updateInboxBaseline(instance, username, 5, 'notification');
			let current = true;
			const notify = vi.fn().mockImplementation(() => {
				current = currentAfter;
				return Promise.resolve(result);
			});

			await new InboxNotificationCoordinator().run(makeUpdate(6, { isCurrent: () => current }), notify);
			expect(notificationBaseline()).toBe(expected);
		}
	);

	it('does not read or notify for a stale queue entry', async () => {
		updateInboxBaseline(instance, username, 5, 'notification');
		const notify = vi.fn();
		await new InboxNotificationCoordinator().run(makeUpdate(6, { isCurrent: () => false }), notify);
		expect(notify).not.toHaveBeenCalled();
		expect(notificationBaseline()).toBe(5);
	});

	it('marks only the matching account inbox read on a drop and commits silently', async () => {
		updateInboxBaseline(instance, username, 5, 'notification');
		const aliceScope = notificationAccountScope(instance, 'alice');
		const bobScope = notificationAccountScope(instance, 'bob');
		addNotification({ title: 'alice', body: 'a', kind: 'inbox', scope: aliceScope });
		addNotification({ title: 'bob', body: 'b', kind: 'inbox', scope: bobScope });
		const notify = vi.fn();

		await new InboxNotificationCoordinator().run(makeUpdate(4), notify);
		const list = get(notificationList);
		expect(list.find((n) => n.scope === aliceScope)?.read).toBe(true);
		expect(list.find((n) => n.scope === bobScope)?.read).toBe(false);
		expect(notificationBaseline()).toBe(4);
		expect(notify).not.toHaveBeenCalled();
	});

	it('commits growth silently while OS notifications are disabled', async () => {
		updateInboxBaseline(instance, username, 5, 'notification');
		const notify = vi.fn();
		await new InboxNotificationCoordinator().run(makeUpdate(6, { osNotificationsEnabled: false }), notify);
		expect(notificationBaseline()).toBe(6);
		expect(notify).not.toHaveBeenCalled();
	});

	it('continues with the next poll after a rejected notification', async () => {
		updateInboxBaseline(instance, username, 5, 'notification');
		const notify = vi.fn().mockRejectedValueOnce(new Error('IPC failed')).mockResolvedValue('sent');
		const coordinator = new InboxNotificationCoordinator();

		await expect(coordinator.run(makeUpdate(6), notify)).rejects.toThrow('IPC failed');
		await coordinator.run(makeUpdate(6), notify);
		expect(notify).toHaveBeenCalledTimes(2);
		expect(notificationBaseline()).toBe(6);
	});

	it('runs different accounts in parallel', async () => {
		updateInboxBaseline(instance, 'alice', 5, 'notification');
		updateInboxBaseline(instance, 'bob', 5, 'notification');
		const aliceClient = { name: 'alice' } as unknown as LemmyHttp;
		const bobClient = { name: 'bob' } as unknown as LemmyHttp;
		let release!: (result: UnreadNotificationResult) => void;
		const alicePending = new Promise<UnreadNotificationResult>((resolve) => {
			release = resolve;
		});
		const notify = vi.fn().mockImplementation((activeClient: LemmyHttp) => {
			return activeClient === aliceClient ? alicePending : Promise.resolve('sent');
		});
		const coordinator = new InboxNotificationCoordinator();

		const alice = coordinator.run(makeUpdate(6, { client: aliceClient }), notify);
		await flushPromises();
		const bob = coordinator.run(makeUpdate(6, { username: 'bob', client: bobClient }), notify);
		await bob;
		expect(notificationBaseline('bob')).toBe(6);
		expect(notificationBaseline('alice')).toBe(5);

		release('sent');
		await alice;
		expect(notificationBaseline('alice')).toBe(6);
	});
});
