<NavDropdown showOpenIcon={false}>
	<span slot="button" class="f-row align-items-center">
		<Avatar src={avatar} icon="user-circle" size="2rem" />
		<span class="sr-only">User Options</span>
	</span>
	<div slot="menu">
		<ul>
			{#each links as link}
				{#if !link.disabled}
					<li>
						{#if link.as === 'a'}
							<a href={link.href} class="button" on:click={link.click}>
								<Icon icon={link.icon} />
								{link.text}
							</a>
						{:else if link.as === 'button'}
							<button on:click={link.click}>
								<Icon icon={link.icon} />
								{link.text}
							</button>
						{/if}
					</li>
				{/if}
			{/each}
		</ul>
	</div>
</NavDropdown>

<script lang="ts">
	import { NavDropdown, Icon } from 'sheodox-ui';
	import Avatar from '$lib/Avatar.svelte';
	import { getAppContext } from '$lib/app-context';
	import { instance, profile, profiles, switchToInstanceDefaultProfile } from '$lib/profiles/profiles';
	import { createEventDispatcher } from 'svelte';
	import { logout } from '$lib/settings/auth';
	import { invalidateAll } from '$app/navigation';
	import { config } from '$lib/config';
	import { endFreezeDiagnosticSession, startFreezeDiagnosticSession } from '$lib/freeze-diagnostics';
	import { postOverlayOpen } from '$lib/feeds/posts/post-overlay';

	const dispatch = createEventDispatcher<{
		accounts: void;
	}>();

	const { siteMeta } = getAppContext();

	// falls back to the user icon when logged out or when avatars are disabled
	$: avatar = $siteMeta.my_user?.local_user_view.person.avatar;
	$: loggedIn = $profile.loggedIn;
	let links: {
		as: string;
		text: string;
		icon: string;
		href?: string;
		disabled?: boolean;
		click?: (e: MouseEvent) => unknown;
	}[];

	$: otherInstanceChoices = Array.from(
		new Set($profiles.filter((p) => p.instance !== $instance).map((p) => p.instance))
	).sort();

	// if force just redirect to this instance from others
	$: forceInstanceChoices = config.forcedInstance === $instance ? [] : [config.forcedInstance];

	// if forced to use one instance only suggest that instance,
	// otherwise show all other instances they have accounts on
	$: allowedInstances = config.forcedInstance ? forceInstanceChoices : otherInstanceChoices;

	function onProfileClick(event: MouseEvent): void {
		// Modified clicks open another tab and must not leave a session behind in
		// this tab. A same-path click needs no replacement session either.
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return;
		}
		const targetPath = `/${$profile.instance}/u/${$profile.username}`.replace(/\/+$/, '');
		if (window.location.pathname.replace(/\/+$/, '') === targetPath) {
			return;
		}
		// Keep the overlay session intact so beforeNavigate records the close in
		// the same session; the destination profile starts its own session later.
		if ($postOverlayOpen) {
			return;
		}
		const session = startFreezeDiagnosticSession('profile-menu');
		if (session) {
			// Fallback for an aborted navigation; the expected ID makes this a
			// no-op after the profile page or an overlay takes over the session.
			setTimeout(() => endFreezeDiagnosticSession('profile-menu-timeout', session), 30_000);
		}
	}

	$: links = [
		{
			text: 'Profile',
			icon: 'user',
			href: `/${$profile.instance}/u/${$profile.username}`,
			click: onProfileClick,
			disabled: !loggedIn,
			as: 'a'
		},
		{ text: 'Settings', icon: 'cog', href: `/${$profile.instance}/settings`, as: 'a' },
		{
			text: 'Switch Account',
			icon: 'circle-user',
			click: () => dispatch('accounts'),
			as: 'button',
			// don't show the switcher if forced to an instance, browsing other instances only support as guest
			disabled: !!config.forcedInstance && $instance !== config.forcedInstance
		},
		{ text: 'Login / Manage Accounts', icon: 'users', href: '/instance', as: 'a' },
		...allowedInstances.map((inst) => ({
			text: 'Switch to ' + inst,
			href: `/${inst}`,
			click: (e: MouseEvent) => {
				// if they clicked, redirect the page, but using a link still lets them middle click to open in a new tab
				e.preventDefault();
				// stores weren't all updating smoothly when using goto/invalidateAll, this works but is a little less smooth
				location.href = `/${inst}`;
			},
			icon: 'shuffle',
			as: 'a'
		})),
		{ text: 'About Fedi-Front', icon: 'address-card', href: `/${$profile.instance}/about`, as: 'a' },
		{ text: 'Help', icon: 'question-circle', href: `/${$profile.instance}/help`, as: 'a' },
		{
			text: 'Logout',
			icon: 'right-from-bracket',
			click: () => {
				logout();
				switchToInstanceDefaultProfile();
				invalidateAll();
			},
			disabled: !$profile.jwt,
			as: 'button'
		}
	];
</script>
