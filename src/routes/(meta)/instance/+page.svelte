<style>
	p {
		margin: 0;
		font-size: var(--sx-font-size-4);
	}

	.login-inputs {
		opacity: 0.6;
	}

	.instance-valid .login-inputs {
		opacity: 1;
	}
</style>

<Title title="Login" />

<h1 class="m-0 sx-font-size-9">Welcome</h1>

<Stack dir="c" gap={4} cl="has-inline-links">
	{#if expiredId}
		<Alert variant="warning">You were logged out, please log in again.</Alert>
	{/if}
	{#if config.showWelcomeLemmyHelp}
		<p>
			Fedi-Front is a desktop-first web UI for <ExternalLink href="https://join-lemmy.org/">Lemmy</ExternalLink>
			and <ExternalLink href="https://join.piefed.social/">PieFed</ExternalLink>, social link aggregators and discussion
			forums for the <ExternalLink href="https://simple.wikipedia.org/wiki/Fediverse">Fediverse</ExternalLink>.
		</p>
	{/if}
	{#if config.showWelcomeInstanceHelp}
		<p>
			If you're new here, first <ExternalLink href="https://join-lemmy.org/instances"
				>find an instance that sounds interesting to you</ExternalLink
			> then come back here.
		</p>
	{/if}
</Stack>

{#if !config.forcedInstance}
	<Alert variant="info">
		<Icon icon="warning" /> This preview supports Lemmy <code>0.18.1+</code> and PieFed Alpha. Lemmy v4 is detected, but
		not supported yet.
	</Alert>
{/if}

<Profiles submittingLoginForm={submitting} />

<form class:instance-valid={parseableInstance} on:submit|preventDefault={onSubmit}>
	<Stack gap={2}>
		{#if errMsg}
			<Alert variant="error">{errMsg}</Alert>
		{/if}
		{#if detectionWarning}
			<Alert variant="warning">{detectionWarning}</Alert>
		{/if}
		{#if !config.forcedInstance}
			<InstancePicker bind:value={instance} />
		{/if}
		{#if softwareProfile.software === 'piefed'}
			<PiefedPreviewNotice version={softwareProfile.version} />
		{/if}
		{#if !config.forcedInstance}
			<Separator>Login Info (Optional)</Separator>
		{/if}

		<div class="login-inputs f-column gap-2">
			<TextInput name="username" bind:value={username}>Username or email (optional)</TextInput>
			<TextInput name="password" bind:value={password} type="password" maxlength={60}>Password</TextInput>
			<TextInput name="totp_2fa_token" bind:value={totp_2fa_token}
				>Two-factor authentication token (if enabled)</TextInput
			>
		</div>
		<BusyButton
			cl="primary mt-6"
			disabled={!instance || !parseableInstance || (!!username && !password) || submitting}
			busy={submitting}
		>
			<span>{username ? 'Sign In' : `Use ${instanceNoProtocol || '???'} as a guest`}</span>
		</BusyButton>
	</Stack>
</form>

{#if parseableInstance && config.showWelcomeAccountCreateButton && canRegister}
	<a href="/instance/signup/{instanceNoProtocol}" class="button secondary text-align-center"
		><Icon icon="user-circle" variant="regular" /> Create an account on {instanceNoProtocol}</a
	>
{/if}

<a href="/{config.forcedInstance || config.defaultInstance}/about" class="text-align-center inline-link"
	>About Fedi-Front / Support Development</a
>

<script lang="ts">
	import { Alert, Icon, TextInput, Stack, ExternalLink } from 'sheodox-ui';
	import InstancePicker from '$lib/InstancePicker.svelte';
	import PiefedPreviewNotice from '$lib/PiefedPreviewNotice.svelte';
	import BusyButton from '$lib/BusyButton.svelte';
	import Separator from '$lib/Separator.svelte';
	import Title from '$lib/Title.svelte';
	import { createLemmyClient } from '$lib/lemmy-client.js';
	import {
		detectAndStoreSoftware,
		ensureSoftwareProfile,
		getSoftwareProfile,
		normalizeHost,
		profileHasCapability,
		softwareProfiles
	} from '$lib/piefed/software';
	import type { GetSiteResponse, Login } from 'lemmy-js-client';
	import Profiles from './Profiles.svelte';
	import { getMessageFromError } from '$lib/error-messages.js';
	import { onDestroy, onMount } from 'svelte';
	import { browser } from '$app/environment';
	import { addProfile, gotoInstance, profiles } from '$lib/profiles/profiles';
	import { config } from '$lib/config';

	let errMsg = '';
	let detectionWarning = '';
	let expiredId: string | null = null;

	let submitting = false;
	let detectionTimer: ReturnType<typeof setTimeout> | undefined;
	let detectedHost = '';

	const regUrlStart = /^https?:\/\//i;

	$: parseableInstance = parseableUrl(instance);
	$: instanceNoProtocol = instance.replace(regUrlStart, '').replace(/\/+$/, '');
	$: softwareProfile = $softwareProfiles[normalizeHost(instanceNoProtocol)] ?? getSoftwareProfile(instanceNoProtocol);
	$: canRegister = profileHasCapability(softwareProfile, 'register');
	$: if (browser) {
		scheduleSoftwareDetection(parseableInstance ? instanceNoProtocol : '');
	}

	let instance = config.forcedInstance || config.defaultInstance || 'lemmy.world',
		username = '',
		password = '',
		totp_2fa_token = '';

	function parseableUrl(url: string) {
		const host = url.replace(regUrlStart, '');

		try {
			new URL('https://' + host);
			return /.\../.test(host);
		} catch (e) {
			return false;
		}
	}

	function scheduleSoftwareDetection(host: string) {
		if (host === detectedHost) {
			return;
		}
		detectedHost = host;
		detectionWarning = '';
		if (detectionTimer) {
			clearTimeout(detectionTimer);
		}
		if (!host) {
			return;
		}

		// Show the PieFed preview notice before login without probing on every
		// keystroke. Submit still performs its explicit validated detection.
		detectionTimer = setTimeout(async () => {
			try {
				const detected = (await ensureSoftwareProfile(host)).profile;
				if (detectedHost === host) {
					detectionWarning = detected.warning ?? '';
				}
			} catch {
				// Avoid an error while the user is still typing. Submit shows the
				// actionable detection error if the instance remains unreachable.
			}
		}, 600);
	}

	onDestroy(() => {
		if (detectionTimer) {
			clearTimeout(detectionTimer);
		}
	});

	async function onSubmit() {
		submitting = true;
		await attemptLogin();
		submitting = false;
	}

	async function attemptLogin() {
		errMsg = '';
		detectionWarning = '';
		instance = (config.forcedInstance || instance)
			.trim()
			.replace(/^https?:\/\//i, '')
			.replace(/\/+$/, '');
		username = username.trim();

		if (!instance) {
			errMsg = 'You must specify a Lemmy or PieFed instance!';
			return;
		}

		const baseUrl = 'https://' + instance;

		let software: Awaited<ReturnType<typeof detectAndStoreSoftware>>;
		try {
			// Validate the backend before the factory selects a client. A validated
			// v3 fallback remains usable, but any uncertainty is shown above.
			software = await detectAndStoreSoftware(instance, { force: true });
		} catch (cause) {
			errMsg = cause instanceof Error ? cause.message : `Could not identify "${instance}".`;
			return;
		}
		detectionWarning = software.warning ?? '';
		if (software.api === 'lemmy-v4') {
			errMsg = `Lemmy v4${
				software.version ? ` (${software.version})` : ''
			} was detected, but Fedi-Front does not support it yet.`;
			return;
		}

		// temporary client to test connection and server details first, then login.
		// a new client is used after that once a jwt is obtained
		const probeClient = createLemmyClient(baseUrl, { useProfile: false }).client;
		let site: GetSiteResponse;

		try {
			site = await probeClient.getSite();
		} catch (e) {
			errMsg = `Error connecting to "${instance}", check to make sure your instance is spelled correctly.`;
			return;
		}

		if (software.software === 'lemmy' && (site.version.startsWith('0.17.') || site.version.startsWith('0.16.'))) {
			errMsg = `Server version (${site.version}) is too low!`;
			return;
		}

		if (username) {
			const loginForm: Login = {
				username_or_email: username,
				password,
				totp_2fa_token: totp_2fa_token ? totp_2fa_token : undefined
			};

			let jwt = '';
			try {
				jwt = (await probeClient.login(loginForm)).jwt ?? '';
			} catch (e) {
				errMsg = 'Login failed: ' + getMessageFromError(e);
				return;
			}

			const client = createLemmyClient(baseUrl, { jwt }).client;

			const site = await client.getSite();

			const user = site.my_user?.local_user_view;

			addProfile(instance, user?.person, jwt, user?.local_user);
		} else {
			addProfile(instance);
		}

		await gotoInstance(instance);
	}

	onMount(() => {
		const u = new URL(location.href),
			instanceParam = u.searchParams.get('instance');
		expiredId = u.searchParams.get('expired');
		const expiredProfile = $profiles.find((p) => p.id === expiredId);

		if (instanceParam) {
			instance = instanceParam;
		}

		if (expiredProfile) {
			instance = expiredProfile.instance;
			username = expiredProfile.username ?? '';
		}
	});
</script>
