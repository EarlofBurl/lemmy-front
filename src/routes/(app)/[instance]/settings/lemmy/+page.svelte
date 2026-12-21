<style>
	form {
		width: 40rem;
		max-width: 100%;
	}
	.settings-hint {
		margin: 0.25rem 0 0;
		font-size: var(--sx-font-size-2);
		opacity: 0.75;
	}
	.preview-details {
		margin: 0.5rem 0 0;
	}
</style>

<form bind:this={settingsForm}>
	<Stack dir="c" gap={4}>
		{#if isPiefed}
			<PiefedPreviewNotice version={softwareProfile.version}>
				<p class="preview-details">
					Only the account fields shown here are currently mapped. Email, default listing, discussion languages,
					score/avatar visibility and avatar/banner upload are not exposed by this integration.
				</p>
			</PiefedPreviewNotice>
			{#if data.localUser.show_read_posts === false}
				<Alert variant="warning">
					Your PieFed account currently has the server-wide “Show read posts” flag disabled. That flag can hide read
					posts outside Fedi-Front’s personal feed too. The checkbox below is local to Fedi-Front and does not change
					the PieFed server flag.
				</Alert>
			{/if}
		{/if}

		<h2>Profile</h2>
		<TextInput name="display_name" value={data.person.display_name ?? ''}>Display Name</TextInput>
		<MarkdownEditor label="Bio" name="bio" value={data.person.bio ?? ''} required={false} />
		{#if !isPiefed}
			<TextInput name="email" value={data.localUser.email ?? ''}>Email</TextInput>
		{/if}
		<TextInput name="matrix_user_id" value={data.person.matrix_user_id ?? ''}>Matrix User</TextInput>
		{#if !isPiefed}
			<ImageInput
				label="Avatar"
				showCurrentUpload={avatarUrl === data.person.avatar}
				bind:currentUploadUrl={avatarUrl}
				name="avatar"
			/>
			<ImageInput
				label="Banner"
				showCurrentUpload={bannerUrl === data.person.banner}
				bind:currentUploadUrl={bannerUrl}
				name="banner"
			/>
		{/if}

		<h2>Feed preferences</h2>
		{#if !isPiefed}
			<LanguageSettings bind:selected={discussionLanguages} languages={data.languages} />
		{/if}
		<Stack dir="r" gap={2}>
			{#if !isPiefed}
				<Select name="default_listing_type" value={data.localUser.default_listing_type} label="Default Listing">
					{#each ListingOptions(true) as opt}
						<option value={opt.value}>{opt.label}</option>
					{/each}
				</Select>
			{/if}
			<Select
				label="Default Sort"
				value={defaultSortValueFor(data.localUser.default_sort_type, isPiefed)}
				name="default_sort_type"
			>
				{#each defaultSortOptionsFor(isPiefed) as opt}
					<option value={opt.value}>{opt.label}</option>
				{/each}
			</Select>
		</Stack>

		<h2>Privacy &amp; content</h2>
		<Checkbox name="show_nsfw" checked={data.localUser.show_nsfw}>Show NSFW content</Checkbox>
		{#if !isPiefed}
			<Checkbox name="show_scores" checked={data.localUser.show_scores}>Show scores</Checkbox>
			<Checkbox name="show_avatars" checked={data.localUser.show_avatars}>Show avatars</Checkbox>
		{/if}
		<Checkbox name="bot_account" checked={data.person.bot_account}>Bot account</Checkbox>
		<Checkbox name="show_bot_accounts" checked={data.localUser.show_bot_accounts}>Show bot accounts</Checkbox>
		<div>
			<Checkbox
				name="show_read_posts"
				checked={isPiefed ? $profile.settings.show_read_posts : data.localUser.show_read_posts}
			>
				{isPiefed ? 'Show read posts in my personal feed' : 'Show read posts'}
			</Checkbox>
			{#if isPiefed}
				<p class="settings-hint">
					Stored locally for this browser/profile. Community and profile feeds, and the background read sync, keep
					showing read posts. Other devices choose this setting separately.
				</p>
			{/if}
		</div>

		<h2>Email notifications</h2>
		<Checkbox name="send_notifications_to_email" checked={data.localUser.send_notifications_to_email}
			>Send notifications to email</Checkbox
		>

		<BusyButton busy={$formState.busy} cl="primary">Save</BusyButton>
	</Stack>
</form>

<script lang="ts">
	import { defaultSortOptionsFor, defaultSortValueFor, ListingOptions } from '$lib/feed-filters';
	import BusyButton from '$lib/BusyButton.svelte';
	import { createStatefulForm } from '$lib/utils';
	import { Alert, TextInput, Checkbox, Stack, Select, createAutoExpireToast } from 'sheodox-ui';
	import type { ListingType, SaveUserSettings, SortType } from 'lemmy-js-client';
	import MarkdownEditor from '$lib/MarkdownEditor.svelte';
	import PiefedPreviewNotice from '$lib/PiefedPreviewNotice.svelte';
	import { profile, updateProfileSettings } from '$lib/profiles/profiles';
	import LanguageSettings from './LanguageSettings.svelte';
	import ImageInput from '$lib/ImageInput.svelte';
	import { getSoftwareProfile, normalizeHost, softwareProfiles } from '$lib/piefed/software';

	$: client = $profile.client;
	$: jwt = $profile.jwt;
	$: softwareProfile = $softwareProfiles[normalizeHost($profile.instance)] ?? getSoftwareProfile($profile.instance);
	$: isPiefed = softwareProfile.software === 'piefed';

	export let data;
	let discussionLanguages = data.discussionLanguages;

	let settingsForm: HTMLFormElement;

	let avatarUrl = data.person.avatar,
		bannerUrl = data.person.banner;

	$: formState = createStatefulForm(settingsForm, async (body) => {
		if (!jwt) {
			return;
		}

		let settings: SaveUserSettings;
		if (isPiefed) {
			settings = {
				display_name: body.display_name as string,
				bio: body.bio as string,
				matrix_user_id: body.matrix_user_id as string,
				default_sort_type: defaultSortValueFor(
					String(body.default_sort_type ?? data.localUser.default_sort_type),
					true
				) as SortType,
				show_nsfw: body.show_nsfw === 'on',
				bot_account: body.bot_account === 'on',
				show_bot_accounts: body.show_bot_accounts === 'on',
				// The adapter deliberately does not send this server-wide PieFed
				// flag. It is used below for the local feed-only profile setting.
				show_read_posts: body.show_read_posts === 'on',
				send_notifications_to_email: body.send_notifications_to_email === 'on'
			};
		} else {
			settings = {
				display_name: body.display_name as string,
				email: body.email as string,
				bio: body.bio as string,
				matrix_user_id: body.matrix_user_id as string,
				default_listing_type: body.default_listing_type as ListingType,
				default_sort_type: body.default_sort_type as SortType,
				discussion_languages: discussionLanguages,
				show_nsfw: body.show_nsfw === 'on',
				show_scores: body.show_scores === 'on',
				show_avatars: body.show_avatars === 'on',
				bot_account: body.bot_account === 'on',
				show_bot_accounts: body.show_bot_accounts === 'on',
				show_read_posts: body.show_read_posts === 'on',
				send_notifications_to_email: body.send_notifications_to_email === 'on',
				avatar: body.avatar as string,
				banner: body.banner as string
			};
		}

		await client.saveUserSettings(settings);

		createAutoExpireToast({
			message: isPiefed
				? 'Supported settings saved. Hide-read remains local to this browser/profile.'
				: 'Your settings have been saved.'
		});

		// Merge with the loaded account so hidden/unsupported fields are not
		// reset to defaults by the local profile-settings mapper.
		updateProfileSettings($profile.id, { ...data.localUser, ...settings });
	});
</script>
