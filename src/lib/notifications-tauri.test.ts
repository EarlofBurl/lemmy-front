import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import type { LemmyHttp } from 'lemmy-js-client';
import { InboxNotificationCoordinator, type InboxNotificationUpdate } from './inbox-notification-coordinator';
import {
	getInboxBaselineResult,
	inboxBaselineStore,
	NOTIFICATION_IPC_TIMEOUT_MS,
	NOTIFICATION_SNIPPET_TIMEOUT_MS,
	notificationList,
	notifyNewUnread,
	sendNotification,
	updateInboxBaseline
} from './notifications';

const tauri = vi.hoisted(() => ({
	isPermissionGranted: vi.fn(),
	sendNotification: vi.fn(),
	isFocused: vi.fn()
}));

vi.mock('./tauri', () => ({
	isTauri: true,
	loadNotificationPlugin: () =>
		Promise.resolve({
			isPermissionGranted: tauri.isPermissionGranted,
			sendNotification: tauri.sendNotification,
			requestPermission: vi.fn()
		}),
	loadWindowApi: () =>
		Promise.resolve({
			getCurrentWindow: () => ({ isFocused: tauri.isFocused })
		})
}));

const instance = 'lemmy.world';
const username = 'alice';

function mockClient() {
	return {
		getReplies: vi.fn().mockResolvedValue({ replies: [] }),
		getPersonMentions: vi.fn().mockResolvedValue({ mentions: [] }),
		getPrivateMessages: vi.fn().mockResolvedValue({ private_messages: [] })
	};
}

function asClient(client: ReturnType<typeof mockClient>): LemmyHttp {
	return client as unknown as LemmyHttp;
}

function makeUpdate(total: number, client: LemmyHttp): InboxNotificationUpdate {
	return {
		client,
		instance,
		username,
		counts: { replies: total, mentions: 0, pms: 0 },
		total,
		osNotificationsEnabled: true,
		isCurrent: () => true,
		notificationsEnabled: () => true
	};
}

function notificationBaseline(): number | undefined {
	const stored = get(inboxBaselineStore);
	return stored && 'version' in stored ? stored.notificationTotals?.[`${instance}:${username}`] : undefined;
}

async function flushPromises(rounds = 20): Promise<void> {
	for (let i = 0; i < rounds; i++) {
		await Promise.resolve();
	}
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	tauri.isPermissionGranted.mockReset().mockResolvedValue(true);
	tauri.sendNotification.mockReset().mockResolvedValue(undefined);
	tauri.isFocused.mockReset().mockResolvedValue(false);
	inboxBaselineStore.set(null);
	notificationList.set([]);
});

afterEach(() => {
	vi.useRealTimers();
});

describe('Tauri notification timeouts', () => {
	it('does not send late after a permission check times out', async () => {
		let resolvePermission!: (granted: boolean) => void;
		tauri.isPermissionGranted.mockReturnValue(
			new Promise<boolean>((resolve) => {
				resolvePermission = resolve;
			})
		);

		const pending = sendNotification('Title', 'Body');
		await flushPromises();
		expect(tauri.isPermissionGranted).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(NOTIFICATION_IPC_TIMEOUT_MS);
		await expect(pending).resolves.toBe(false);

		resolvePermission(true);
		await flushPromises();
		expect(tauri.sendNotification).not.toHaveBeenCalled();
	});

	it('does not fetch or send late after the focus check times out', async () => {
		let resolveFocus!: (focused: boolean) => void;
		tauri.isFocused.mockReturnValue(
			new Promise<boolean>((resolve) => {
				resolveFocus = resolve;
			})
		);
		const client = mockClient();

		const pending = notifyNewUnread(asClient(client), instance, { replies: 1, mentions: 0, pms: 0 });
		await flushPromises();
		expect(tauri.isFocused).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(NOTIFICATION_IPC_TIMEOUT_MS);
		await expect(pending).resolves.toBe('unavailable');

		resolveFocus(false);
		await flushPromises();
		expect(client.getReplies).not.toHaveBeenCalled();
		expect(tauri.sendNotification).not.toHaveBeenCalled();
	});

	it('sends without a snippet when snippet fetching times out', async () => {
		const client = mockClient();
		client.getReplies.mockReturnValue(new Promise(() => {}));

		const pending = notifyNewUnread(asClient(client), instance, { replies: 1, mentions: 0, pms: 0 });
		await flushPromises();
		expect(client.getReplies).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(NOTIFICATION_SNIPPET_TIMEOUT_MS);
		await flushPromises();

		await expect(pending).resolves.toBe('sent');
		expect(tauri.sendNotification).toHaveBeenCalledTimes(1);
		expect(tauri.sendNotification.mock.calls[0][0]).toMatchObject({
			title: '1 new on lemmy.world',
			body: '1 reply'
		});
	});

	it('releases a hung account queue and ignores the late IPC completion', async () => {
		updateInboxBaseline(instance, username, 5, 'notification');
		let resolveFirstSend!: () => void, markFirstSendStarted!: () => void, markSecondSendStarted!: () => void;
		const firstSendStarted = new Promise<void>((resolve) => {
				markFirstSendStarted = resolve;
			}),
			secondSendStarted = new Promise<void>((resolve) => {
				markSecondSendStarted = resolve;
			});
		tauri.sendNotification
			.mockImplementationOnce(() => {
				markFirstSendStarted();
				return new Promise<void>((resolve) => {
					resolveFirstSend = resolve;
				});
			})
			.mockImplementationOnce(() => {
				markSecondSendStarted();
				return Promise.resolve();
			});
		const client = asClient(mockClient());
		const coordinator = new InboxNotificationCoordinator();
		const notify = vi.fn(notifyNewUnread);
		expect(notificationBaseline()).toBe(5);
		expect(getInboxBaselineResult(instance, username, 6, 'notification')).toBe('grew');

		const first = coordinator.run(makeUpdate(6, client), notify);
		await firstSendStarted;
		expect(notify).toHaveBeenCalledTimes(1);
		expect(tauri.sendNotification).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(NOTIFICATION_IPC_TIMEOUT_MS);
		await first;
		expect(notificationBaseline()).toBe(6);

		const second = coordinator.run(makeUpdate(7, client));
		await secondSendStarted;
		await second;
		expect(tauri.sendNotification).toHaveBeenCalledTimes(2);
		expect(notificationBaseline()).toBe(7);

		resolveFirstSend();
		await flushPromises();
		expect(notificationBaseline()).toBe(7);
		expect(tauri.sendNotification).toHaveBeenCalledTimes(2);
	});
});
