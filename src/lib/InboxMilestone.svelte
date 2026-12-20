<style lang="scss">
	.notification-item {
		align-items: flex-start;
		border-bottom: 1px solid var(--sx-gray-transparent-dark);
		cursor: pointer;
	}
	.notification-item.unread {
		background: var(--sx-orange-transparent, rgba(255, 140, 0, 0.12));
	}
	.notification-item-main {
		display: flex;
		gap: 0.5rem;
		flex: 1;
		min-width: 0;
		text-align: left;
		padding: 0.5rem 0.25rem 0.5rem 0.75rem;
	}
	.notification-item-text {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		flex: 1;
		min-width: 0;
	}
	.notification-thumb {
		width: 3rem;
		height: 3rem;
		object-fit: cover;
		border-radius: 0.3rem;
		flex-shrink: 0;
		align-self: center;
	}
	.notification-item-top {
		justify-content: space-between;
		gap: 0.5rem;
	}
	.notification-item time {
		font-size: 0.75rem;
		opacity: 0.7;
		white-space: nowrap;
	}
	.notification-community {
		font-size: 0.75rem;
		opacity: 0.7;
	}
	.notification-body {
		font-size: 0.85rem;
		opacity: 0.85;
		overflow: hidden;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
	}
	.notification-dismiss {
		align-self: flex-start;
		background: none;
		border: none;
		color: var(--sx-text-color);
		opacity: 0.5;
		cursor: pointer;
		padding: 0.5rem 0.6rem;
		flex-shrink: 0;
	}
	.notification-dismiss:hover {
		opacity: 1;
	}
</style>

<div
	class="notification-item f-row align-items-start"
	class:unread={!notification.read}
	role="button"
	tabindex="0"
	on:click={() => dispatch('open', notification)}
	on:keydown={(event) => {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			dispatch('open', notification);
		}
	}}
>
	<div class="notification-item-main">
		{#if notification.image}
			<img class="notification-thumb" src={notification.image} alt="" loading="lazy" />
		{/if}
		<div class="notification-item-text">
			<span class="f-row align-items-center notification-item-top">
				<strong>{notification.title}</strong>
				<time>{toRelativeTime(new Date(notification.ts).toISOString())}</time>
			</span>
			{#if notification.community}
				<span class="notification-community">in {notification.community}</span>
			{/if}
			{#if notification.body}
				<span class="notification-body">{notification.body}</span>
			{/if}
		</div>
	</div>
	<button
		class="notification-dismiss"
		title="Dismiss"
		aria-label="Dismiss notification"
		on:click|stopPropagation={() => dispatch('dismiss', notification.id)}
	>
		<Icon icon="xmark" />
	</button>
</div>

<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import { Icon } from 'sheodox-ui';
	import type { AppNotification } from './notifications';
	import { toRelativeTime } from './utils';

	export let notification: AppNotification;

	const dispatch = createEventDispatcher<{
		open: AppNotification;
		dismiss: string;
	}>();
</script>
