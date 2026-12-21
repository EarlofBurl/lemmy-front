import type { LemmyHttp } from 'lemmy-js-client';
import { KeyedTaskQueue } from './keyed-task-queue';
import {
	getInboxBaselineResult,
	markInboxNotificationsRead,
	notificationAccountScope,
	notifyNewUnread,
	updateInboxBaseline,
	type UnreadCounts
} from './notifications';

export interface InboxNotificationUpdate {
	client: LemmyHttp;
	instance: string;
	username: string | undefined;
	counts: UnreadCounts;
	total: number;
	osNotificationsEnabled: boolean;
	isCurrent: () => boolean;
	notificationsEnabled: () => boolean;
}

export type NotifyNewUnread = typeof notifyNewUnread;

/** Serializes the complete notification read/send/commit sequence per account. */
export class InboxNotificationCoordinator {
	private queue = new KeyedTaskQueue<string>();

	run(update: InboxNotificationUpdate, notify: NotifyNewUnread = notifyNewUnread): Promise<void> {
		const { client, instance, username, counts, total, osNotificationsEnabled, isCurrent, notificationsEnabled } =
			update;
		const scope = notificationAccountScope(instance, username);

		return this.queue.run(scope, async () => {
			if (!isCurrent()) {
				return;
			}
			const result = getInboxBaselineResult(instance, username, total, 'notification');
			if (result === 'dropped') {
				markInboxNotificationsRead(scope);
			}
			if (result === 'grew' && osNotificationsEnabled) {
				const notification = await notify(client, instance, counts, () => isCurrent() && notificationsEnabled());
				// A delivered notification must be committed even if the account changes
				// immediately afterwards, otherwise it can fire twice. Stale results never
				// commit; unavailable results commit only in the still-current account.
				if (notification === 'sent' || (notification === 'unavailable' && isCurrent())) {
					updateInboxBaseline(instance, username, total, 'notification');
				}
			} else if (result !== 'same') {
				// Seed/drop and growth while OS notifications are disabled are silent.
				updateInboxBaseline(instance, username, total, 'notification');
			}
		});
	}
}
