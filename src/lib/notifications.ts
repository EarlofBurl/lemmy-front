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
import { derived, get } from 'svelte/store';
import { localStorageBackedStore } from './utils';
import { nameAtInstance } from './nav-utils';
import { isTauri, loadNotificationPlugin, loadWindowApi } from './tauri';
import { accountScope } from './account-scope';

export const NOTIFICATION_IPC_TIMEOUT_MS = 10_000;
export const NOTIFICATION_SNIPPET_TIMEOUT_MS = 5_000;

/**
 * Bounds one external wait. A late operation only settles an already-decided
 * race; it must not resume the notification workflow or commit an old baseline.
 */
async function withNotificationTimeout<T>(operation: () => Promise<T>, fallback: T, timeoutMS: number): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<T>((resolve) => {
		timer = setTimeout(() => resolve(fallback), timeoutMS);
	});
	try {
		return await Promise.race([Promise.resolve().then(operation), timeout]);
	} finally {
		if (timer !== undefined) {
			clearTimeout(timer);
		}
	}
}

/*
 * In-app notification list (the bell dropdown in the header), persisted to
 * localStorage so it survives reloads. OS/browser notifications and this
 * list share the same sources: new unread inbox items and score milestones
 * on your own posts/comments. Clicking an entry opens its url.
 */
export interface AppNotification {
	id: string;
	ts: number;
	title: string;
	body: string;
	url?: string;
	read: boolean;
	// optional extra context shown in the dropdown (e.g. the community a
	// milestone was reached in, and the post's thumbnail)
	community?: string;
	image?: string;
	// what kind of notification this is; inbox entries auto-clear once the
	// inbox is read
	kind?: 'inbox' | 'milestone';
	// dedupe key — an entry with the same key is never added twice
	key?: string;
	// account scope for milestones (instance + username); older entries have
	// no scope and are handled as legacy history by the UI
	scope?: string;
}

// Older milestone entries used /c/<community>/post/<id>, which only has
// edit/delete child routes. Keep those persisted entries clickable while
// new entries use the canonical /post/<id> route.
export function normalizeNotificationUrl(url: string): string {
	return url.replace(/^(\/[^/]+)\/c\/[^/]+\/post\/(\d+)\/?$/, '$1/post/$2');
}

export const notificationAccountScope = accountScope;

// Milestone history is account-specific. Legacy entries had no scope: never
// resurrect an unread one on a new login, but keep read history on the same
// instance so the existing history feature is not needlessly discarded.
// `includeRead=false` is used by the bell, which only shows open milestones.
export function milestoneNotificationMatchesAccount(
	n: AppNotification,
	instance: string,
	username: string | undefined,
	includeRead = true
): boolean {
	if (!includeRead && n.read) {
		return false;
	}
	if (n.scope) {
		return n.scope === notificationAccountScope(instance, username);
	}
	const urlInstance = n.url?.match(/^\/([^/]+)/)?.[1]?.toLowerCase();
	return n.read && urlInstance === instance.toLowerCase();
}

export function isMilestoneNotification(n: AppNotification): boolean {
	if (n.kind) {
		return n.kind === 'milestone';
	}
	// The title and scope checks cover entries written before `kind` was introduced.
	return n.scope !== undefined || /\bupvotes?!/i.test(n.title);
}

export function isInboxNotification(n: AppNotification): boolean {
	if (n.kind) {
		return n.kind === 'inbox';
	}
	return n.key?.startsWith('inbox:') === true || n.url?.endsWith('/inbox') === true;
}

/** Bell visibility without deleting persisted history while the opt-in is off. */
export function notificationMatchesBell(
	n: AppNotification,
	instance: string,
	username: string | undefined,
	upvoteMilestoneNotifications: boolean
): boolean {
	if (isMilestoneNotification(n)) {
		return upvoteMilestoneNotifications && milestoneNotificationMatchesAccount(n, instance, username, false);
	}
	if (isInboxNotification(n)) {
		// Unscoped legacy inbox entries cannot be assigned to an account safely.
		// Keep them in storage, but do not show their snippets to another account.
		return n.scope === notificationAccountScope(instance, username);
	}
	return true;
}

const NOTIFICATION_LIST_KEY = 'notification-list';
const NOTIFICATION_LIST_MAX = 100;

export const notificationList = localStorageBackedStore<AppNotification[]>(NOTIFICATION_LIST_KEY, []);
export const unreadNotificationCount = derived(notificationList, ($l) => $l.reduce((n, x) => n + (x.read ? 0 : 1), 0));

let notifSeq = 0;

export function addNotification(n: {
	title: string;
	body: string;
	url?: string;
	community?: string;
	image?: string;
	kind?: 'inbox' | 'milestone';
	key?: string;
	scope?: string;
}): AppNotification | undefined {
	// Dedupe by key so re-polls/reloads never create duplicate entries. Refresh
	// the details of an existing entry so older items gain snippets/context,
	// while preserving its identity, timestamp and read state.
	if (n.key) {
		const existing = get(notificationList).find((x) => x.key === n.key);
		if (existing) {
			notificationList.update((list) =>
				list.map((x) =>
					x.id === existing.id
						? {
								...x,
								...n,
								id: x.id,
								ts: x.ts,
								read: x.read,
								url: n.url ? normalizeNotificationUrl(n.url) : x.url
						  }
						: x
				)
			);
			return undefined;
		}
	}
	const entry: AppNotification = {
		id: `${Date.now()}-${notifSeq++}`,
		ts: Date.now(),
		read: false,
		...n,
		...(n.url ? { url: normalizeNotificationUrl(n.url) } : {})
	};
	notificationList.update((l) => [entry, ...l].slice(0, NOTIFICATION_LIST_MAX));
	return entry;
}

export function markNotificationRead(id: string): void {
	notificationList.update((l) => l.map((x) => (x.id === id && !x.read ? { ...x, read: true } : x)));
}

// dismiss: remove the entry from the list entirely
export function removeNotification(id: string): void {
	notificationList.update((l) => l.filter((x) => x.id !== id));
}

export function markAllNotificationsRead(scope: string, includeMilestones = true): void {
	notificationList.update((l) =>
		l.map((x) => {
			const accountScoped = isMilestoneNotification(x) || isInboxNotification(x);
			const wrongAccount = accountScoped && x.scope !== scope;
			// Never clear another account's history or hidden opted-out milestones.
			// Generic unscoped entries retain their previous global behavior.
			if (x.read || (!includeMilestones && isMilestoneNotification(x)) || wrongAccount) {
				return x;
			}
			return { ...x, read: true };
		})
	);
}

// inbox entries are stale once the unread inbox count drops (the user read
// their inbox), so they don't count as unread notifications anymore
export function markInboxNotificationsRead(scope: string): void {
	notificationList.update((l) =>
		l.map((x) => (isInboxNotification(x) && x.scope === scope ? { ...x, read: true } : x))
	);
}

/*
 * Persisted per-account baselines of the unread inbox count. Without them,
 * every page reload would look like "the unread count grew" and re-fire the
 * notification (and write a duplicate entry into the bell dropdown).
 */
const INBOX_BASELINE_KEY = 'inbox-unread-baseline';
export interface LegacyInboxBaseline {
	instance: string;
	total: number;
}
export interface InboxBaselineV2 {
	version: 2;
	totals: Record<string, number>;
	notificationTotals?: Record<string, number>;
}
export const inboxBaselineStore = localStorageBackedStore<InboxBaselineV2 | LegacyInboxBaseline | null>(
	INBOX_BASELINE_KEY,
	null
);

function isV2Baseline(value: InboxBaselineV2 | LegacyInboxBaseline | null): value is InboxBaselineV2 {
	return (
		value !== null &&
		'version' in value &&
		value.version === 2 &&
		typeof value.totals === 'object' &&
		value.totals !== null &&
		!Array.isArray(value.totals)
	);
}

export type InboxBaselineResult = 'seeded' | 'grew' | 'dropped' | 'same';
export type InboxBaselineChannel = 'details' | 'notification';

function baselineState(instance: string, username: string | undefined, channel: InboxBaselineChannel) {
	const scope = notificationAccountScope(instance, username),
		stored = get(inboxBaselineStore),
		// A legacy per-instance value has no username and must not be assigned
		// to whichever account happens to log in first after the upgrade.
		totals = isV2Baseline(stored) ? { ...stored.totals } : {},
		notificationTotals = isV2Baseline(stored) ? { ...(stored.notificationTotals ?? {}) } : {},
		values = channel === 'notification' ? notificationTotals : totals;
	return {
		scope,
		totals,
		notificationTotals,
		values,
		previous: values[scope] as number | undefined
	};
}

function baselineResult(previous: number | undefined, total: number): InboxBaselineResult {
	if (previous === total) {
		return 'same';
	}
	if (previous === undefined) {
		return 'seeded';
	}
	return total > previous ? 'grew' : 'dropped';
}

/** Compare without committing, so canceled async work can be retried later. */
export function getInboxBaselineResult(
	instance: string,
	username: string | undefined,
	total: number,
	channel: InboxBaselineChannel = 'details'
): InboxBaselineResult {
	return baselineResult(baselineState(instance, username, channel).previous, total);
}

export function updateInboxBaseline(
	instance: string,
	username: string | undefined,
	total: number,
	channel: InboxBaselineChannel = 'details'
): InboxBaselineResult {
	const { scope, totals, notificationTotals, values, previous } = baselineState(instance, username, channel),
		result = baselineResult(previous, total);
	if (result === 'same') {
		return result;
	}
	values[scope] = total;
	inboxBaselineStore.set({ version: 2, totals, notificationTotals });
	return result;
}

export async function requestNotificationPermission(): Promise<boolean> {
	if (isTauri) {
		const { isPermissionGranted, requestPermission } = await loadNotificationPlugin();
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

export const NOTIFICATION_OPEN_EVENT = 'fedi-front:notification-open';

export function openNotificationUrl(url: string): void {
	window.dispatchEvent(new CustomEvent(NOTIFICATION_OPEN_EVENT, { detail: normalizeNotificationUrl(url) }));
}

export function notificationActionUrl(
	actionId: string,
	extra: Record<string, unknown> | undefined
): string | undefined {
	if (actionId !== 'tap') {
		return undefined;
	}
	const url = extra?.url;
	return typeof url === 'string' ? normalizeNotificationUrl(url) : undefined;
}

export async function sendNotification(title: string, body: string, url?: string): Promise<boolean> {
	if (isTauri) {
		const plugin = await withNotificationTimeout<typeof import('@tauri-apps/plugin-notification') | null>(
			() => loadNotificationPlugin(),
			null,
			NOTIFICATION_IPC_TIMEOUT_MS
		);
		if (!plugin) {
			return false;
		}
		const granted = await withNotificationTimeout<boolean | null>(
			() => plugin.isPermissionGranted(),
			null,
			NOTIFICATION_IPC_TIMEOUT_MS
		);
		if (granted !== true) {
			return false;
		}
		return withNotificationTimeout(
			async () => {
				await plugin.sendNotification({
					title,
					body,
					...(url ? { extra: { url: normalizeNotificationUrl(url) } } : {})
				});
				return true;
			},
			false,
			NOTIFICATION_IPC_TIMEOUT_MS
		);
	}

	if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
		return false;
	}
	const n = new Notification(title, { body });
	// Navigation happens only for an explicit click, never when the
	// notification is displayed, the tab gains focus or the app reloads.
	n.onclick = () => {
		window.focus();
		if (url) {
			openNotificationUrl(url);
		}
	};
	return true;
}

// Legacy builds queued URLs when showing a notification and navigated on the
// next focus/reload. Remove that stale state without consuming it as a click.
const PENDING_URLS_KEY = 'pending-notification-urls';

export function clearPendingNotificationUrls(): void {
	try {
		localStorage.removeItem(PENDING_URLS_KEY);
	} catch {
		// Storage can be blocked; there is no queue left to navigate in that case.
	}
}

export interface UnreadCounts {
	replies: number;
	mentions: number;
	pms: number;
}

type SnippetResponses = [GetRepliesResponse | null, GetPersonMentionsResponse | null, PrivateMessagesResponse | null];

function snippetOf(text: string, max = 120): string {
	const clean = text.replace(/\s+/g, ' ').trim();
	return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

const INBOX_ITEM_LIMIT = 5;
const INBOX_NOTIF_MAX = 8;

// one dropdown entry per newest unread inbox item (reply / mention / PM) with
// sender, community, post thumbnail, snippet and a deep link to the item
export async function addInboxNotifications(
	client: LemmyHttp,
	instance: string,
	username: string | undefined,
	isCurrent: () => boolean = () => true
): Promise<void> {
	const scope = notificationAccountScope(instance, username);
	if (!isCurrent()) {
		return;
	}
	const [replies, mentions, pms] = await Promise.all([
		client.getReplies({ unread_only: true, limit: INBOX_ITEM_LIMIT }).catch(() => null),
		client.getPersonMentions({ unread_only: true, limit: INBOX_ITEM_LIMIT }).catch(() => null),
		client.getPrivateMessages({ unread_only: true, limit: INBOX_ITEM_LIMIT }).catch(() => null)
	]);
	if (!isCurrent()) {
		return;
	}

	type Entry = { published: string; n: Parameters<typeof addNotification>[0] };
	const entries: Entry[] = [];
	for (const r of replies?.replies ?? []) {
		entries.push({
			published: r.comment.published,
			n: {
				title: `New reply from ${nameAtInstance(r.creator)}`,
				body: snippetOf(r.comment.content),
				url: `/${instance}/comment/${r.comment.id}`,
				community: nameAtInstance(r.community),
				image: r.post.thumbnail_url ?? undefined,
				kind: 'inbox',
				scope,
				key: `inbox:reply:${r.comment_reply.id}:${scope}`
			}
		});
	}
	for (const m of mentions?.mentions ?? []) {
		entries.push({
			published: m.comment.published,
			n: {
				title: `New mention from ${nameAtInstance(m.creator)}`,
				body: snippetOf(m.comment.content),
				url: `/${instance}/comment/${m.comment.id}`,
				community: nameAtInstance(m.community),
				image: m.post.thumbnail_url ?? undefined,
				kind: 'inbox',
				scope,
				key: `inbox:mention:${m.person_mention.id}:${scope}`
			}
		});
	}
	for (const p of pms?.private_messages ?? []) {
		entries.push({
			published: p.private_message.published,
			n: {
				title: `New private message from ${nameAtInstance(p.creator)}`,
				body: snippetOf(p.private_message.content),
				url: `/${instance}/message/${p.creator.id}`,
				kind: 'inbox',
				scope,
				key: `inbox:pm:${p.private_message.id}:${scope}`
			}
		});
	}

	entries.sort((a, b) => b.published.localeCompare(a.published));
	for (const e of entries.slice(0, INBOX_NOTIF_MAX)) {
		if (!isCurrent()) {
			return;
		}
		addNotification(e.n);
	}
}

// mark the inbox item behind a notification key as read on the server, so
// opening a notification from the bell dropdown also clears the unread count
// (viewing a comment alone does NOT mark the reply/mention/PM as read)
export async function markInboxItemRead(client: LemmyHttp, key: string | undefined): Promise<void> {
	if (!key?.startsWith('inbox:')) {
		return;
	}
	const [, kind, idStr] = key.split(':');
	const id = Number(idStr);
	if (!id) {
		return;
	}
	try {
		if (kind === 'reply') {
			await client.markCommentReplyAsRead({ comment_reply_id: id, read: true });
		} else if (kind === 'mention') {
			await client.markPersonMentionAsRead({ person_mention_id: id, read: true });
		} else if (kind === 'pm') {
			await client.markPrivateMessageAsRead({ private_message_id: id, read: true });
		}
	} catch {
		// already read / gone — nothing to do
	}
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

// called from the unread poll when the persisted inbox baseline grew
// (see updateInboxBaseline): summarizes the newest unread items into one
// OS/browser notification
export type UnreadNotificationResult = 'sent' | 'unavailable' | 'stale';

export async function notifyNewUnread(
	client: LemmyHttp,
	instance: string,
	counts: UnreadCounts,
	isCurrent: () => boolean = () => true
): Promise<UnreadNotificationResult> {
	if (!isCurrent()) {
		return 'stale';
	}
	if (!isTauri && typeof Notification === 'undefined') {
		return 'unavailable';
	}

	const total = counts.replies + counts.mentions + counts.pms;
	if (total === 0) {
		return 'unavailable';
	}

	// the in-app unread badge is already visible when the window is focused
	if (isTauri) {
		const windowApi = await withNotificationTimeout<typeof import('@tauri-apps/api/window') | null>(
			() => loadWindowApi(),
			null,
			NOTIFICATION_IPC_TIMEOUT_MS
		);
		if (!isCurrent()) {
			return 'stale';
		}
		if (!windowApi) {
			return 'unavailable';
		}
		const focused = await withNotificationTimeout<boolean | null>(
			() => windowApi.getCurrentWindow().isFocused(),
			null,
			NOTIFICATION_IPC_TIMEOUT_MS
		);
		if (!isCurrent()) {
			return 'stale';
		}
		if (focused === null || focused) {
			return 'unavailable';
		}
	}

	const [replies, mentions, pms] = await withNotificationTimeout<SnippetResponses>(
		() =>
			Promise.all([
				client.getReplies({ unread_only: true, limit: 3 }).catch(() => null),
				client.getPersonMentions({ unread_only: true, limit: 3 }).catch(() => null),
				client.getPrivateMessages({ unread_only: true, limit: 3 }).catch(() => null)
			]),
		[null, null, null],
		NOTIFICATION_SNIPPET_TIMEOUT_MS
	);
	if (!isCurrent()) {
		return 'stale';
	}

	const bits: string[] = [];
	if (counts.replies) bits.push(`${counts.replies} ${counts.replies === 1 ? 'reply' : 'replies'}`);
	if (counts.mentions) bits.push(`${counts.mentions} ${counts.mentions === 1 ? 'mention' : 'mentions'}`);
	if (counts.pms) bits.push(`${counts.pms} ${counts.pms === 1 ? 'private message' : 'private messages'}`);

	const sent = await sendNotification(
		`${total} new on ${instance}`,
		bits.join(', ') + newestSnippet(replies, mentions, pms)
	);
	return sent ? 'sent' : 'unavailable';
}
