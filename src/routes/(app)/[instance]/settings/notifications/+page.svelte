<style>
	.filter-hint {
		margin: 0;
		color: var(--sx-gray-transparent-lighter-text);
		font-size: var(--sx-font-size-2);
	}
</style>

<Stack dir="c" gap={4} align="start">
	<h2>Replies, mentions and messages</h2>
	<div class="mx-2 f-column gap-1">
		<Checkbox bind:checked={$notificationsEnabled} on:change={onNotificationsToggle}
			>Notify me about new replies, mentions and messages</Checkbox
		>
		{#if $notificationsEnabled}
			<p class="filter-hint">
				{#if isTauri}
					OS notifications on your desktop while the app window is not focused.
					{#if notifPermission === 'denied'}Blocked in the OS — allow notifications for Fedi-Front in your system
						settings.{/if}
				{:else if typeof Notification !== 'undefined'}
					Browser notifications while this site is open in a tab (fully closed tabs would need web push, which is not
					built).
					{#if notifPermission === 'granted'}
						Active — new replies, mentions and messages will pop up as notifications.
					{:else if notifPermission === 'denied'}
						Blocked — click the lock/tune icon in the address bar and allow notifications for this site.
					{:else}
						Not asked yet — the browser will ask for permission now, or click the test button below.
					{/if}
				{/if}
			</p>
			<button class="button secondary" on:click={sendTestNotification}>Send test notification</button>
		{/if}
	</div>

	<h2>Upvote milestones</h2>
	<div class="mx-2 f-column gap-1">
		<Checkbox bind:checked={$upvoteMilestoneNotifications}>Show optional upvote milestone notifications</Checkbox>
		{#if $upvoteMilestoneNotifications}
			<p class="filter-hint">
				Optional and not standard Lemmy: local in-app entries at 5, 10, 50, 100 and 1000 upvotes for your own posts and
				comments. Browser/OS pop-ups also require the notification setting above.
			</p>
		{/if}
	</div>
</Stack>

<script lang="ts">
	import { Stack, Checkbox, createAutoExpireToast } from 'sheodox-ui';
	import { getSettingsContext } from '$lib/settings-context';
	import { isTauri } from '$lib/tauri';
	import { requestNotificationPermission, sendNotification, addNotification } from '$lib/notifications';
	import { profile } from '$lib/profiles/profiles';
	import { onMount } from 'svelte';

	const { notificationsEnabled, upvoteMilestoneNotifications } = getSettingsContext();

	async function onNotificationsToggle() {
		if ($notificationsEnabled && !(await requestNotificationPermission())) {
			$notificationsEnabled = false;
			createAutoExpireToast({
				message: 'Notifications were blocked — allow them in your browser/OS settings.'
			});
		}
		await refreshNotifPermission();
	}

	async function sendTestNotification() {
		if (!(await requestNotificationPermission())) {
			createAutoExpireToast({ message: 'Notifications are not permitted — check your browser/OS settings.' });
			await refreshNotifPermission();
			return;
		}
		await sendNotification('Fedi-Front test', 'If you see this, notifications work.');
		// also drop a sample entry into the bell dropdown so the dropdown
		// itself (click, dismiss, mark all read) can be tested right away
		addNotification({
			title: 'Test notification',
			body: 'This is a sample entry in the notifications dropdown. Click it to go to your profile, or dismiss it with the x.',
			url: `/${$profile.instance}/u/${$profile.username}`,
			community: $profile.instance,
			key: `test:${Date.now()}`
		});
		createAutoExpireToast({ message: 'Test notification sent — check the bell dropdown in the header.' });
	}

	let notifPermission: 'granted' | 'denied' | 'default' | 'unknown' = 'unknown';

	async function refreshNotifPermission() {
		if (isTauri) {
			const { isPermissionGranted } = await import('@tauri-apps/plugin-notification');
			notifPermission = (await isPermissionGranted()) ? 'granted' : 'default';
		} else if (typeof Notification !== 'undefined') {
			notifPermission = Notification.permission;
		}
	}

	onMount(async () => {
		// with the toggle on, surface the browser/OS permission prompt once
		// when the notifications settings page opens and no permission has been decided yet
		if (!$notificationsEnabled) {
			return;
		}
		await refreshNotifPermission();
		if (notifPermission === 'default' && !localStorage.getItem('notif-perm-asked')) {
			localStorage.setItem('notif-perm-asked', '1');
			await requestNotificationPermission();
			await refreshNotifPermission();
		}
	});
</script>
