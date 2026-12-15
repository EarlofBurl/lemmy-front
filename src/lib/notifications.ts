// desktop (tauri) and web (browser Notification API) notifications, sharing one
// code path: when the unread count grows, the newest inbox items are summarized
// into one OS/browser notification. In the web app this works while the site is
// open in a tab (even in the background); fully closed tabs would need Web Push
// with a relay service, which we don't have.
import type {
	GetPersonMentionsResponse,
	GetRepliesResponse,
	LemmyHttp,
	PrivateMessagesResponse
} from 'lemmy-js-client';
import { isTauri } from './tauri';

let lastNotifiedTotal = -1;
let lastNotifiedInstance = '';

export async function requestNotificationPermission(): Promise<boolean> {
	if (isTauri) {
		const { isPermissionGranted, requestPermission } = await import('@tauri-apps/plugin-notification');
		if (await isPermissionGranted()) {
			return true;
		}
		return (await requestPermission()) === 'granted';
	}

	if (typeof Notification === 'undefined') {
		return false;
	}
	if (Notification.permission === 'granted') {
		return true;
	}
	if (Notification.permission === 'denied') {
		return false;
	}
	return (await Notification.requestPermission()) === 'granted';
}

export async function sendNotification(title: string, body: string): Promise<void> {
	if (isTauri) {
		const { isPermissionGranted, sendNotification: send } = await import('@tauri-apps/plugin-notification');
		if (await isPermissionGranted()) {
			send({ title, body });
		}
		return;
	}

	if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
		new Notification(title, { body });
	}
}

interface UnreadCounts {
	replies: number;
	mentions: number;
	pms: number;
}

function newestSnippet(
	replies: GetRepliesResponse | null,
	mentions: GetPersonMentionsResponse | null,
	pms: PrivateMessagesResponse | null
): string {
	// pick the most recent of the fetched items for a one-line preview
	const candidates: { published: string; text: string }[] = [];
	for (const r of replies?.replies ?? []) {
		candidates.push({ published: r.comment.published, text: r.comment.content });
	}
	for (const m of mentions?.mentions ?? []) {
		candidates.push({ published: m.comment.published, text: m.comment.content });
	}
	for (const p of pms?.private_messages ?? []) {
		candidates.push({ published: p.private_message.published, text: p.private_message.content });
	}
	const newest = candidates.sort((a, b) => b.published.localeCompare(a.published))[0];
	return newest ? `\n“${newest.text.replace(/\s+/g, ' ').slice(0, 100)}”` : '';
}

// called from the unread poll: notifies once per growth of the unread count
export async function notifyNewUnread(client: LemmyHttp, instance: string, counts: UnreadCounts): Promise<void> {
	if (!isTauri && typeof Notification === 'undefined') {
		return;
	}

	const total = counts.replies + counts.mentions + counts.pms;

	// the user read their inbox since the last poll, reset the baseline
	if (instance !== lastNotifiedInstance) {
		lastNotifiedInstance = instance;
		lastNotifiedTotal = -1;
	}
	if (total < lastNotifiedTotal) {
		lastNotifiedTotal = total;
	}
	if (total === 0 || total <= lastNotifiedTotal) {
		return;
	}
	lastNotifiedTotal = total;

	// the in-app unread badge is already visible when the window is focused
	if (isTauri) {
		const { getCurrentWindow } = await import('@tauri-apps/api/window');
		if (await getCurrentWindow().isFocused()) {
			return;
		}
	}

	const [replies, mentions, pms] = await Promise.all([
		client.getReplies({ unread_only: true, limit: 3 }).catch(() => null),
		client.getPersonMentions({ unread_only: true, limit: 3 }).catch(() => null),
		client.getPrivateMessages({ unread_only: true, limit: 3 }).catch(() => null)
	]);

	const bits: string[] = [];
	if (counts.replies) bits.push(`${counts.replies} ${counts.replies === 1 ? 'reply' : 'replies'}`);
	if (counts.mentions) bits.push(`${counts.mentions} ${counts.mentions === 1 ? 'mention' : 'mentions'}`);
	if (counts.pms) bits.push(`${counts.pms} ${counts.pms === 1 ? 'private message' : 'private messages'}`);

	await sendNotification(`${total} new on ${instance}`, bits.join(', ') + newestSnippet(replies, mentions, pms));
}
