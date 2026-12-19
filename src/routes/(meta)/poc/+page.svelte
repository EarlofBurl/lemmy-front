<style lang="scss">
	.poc {
		max-width: 46rem;
		margin: 1rem auto;
		padding: 0 1rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}
	h1 {
		font-size: 1.4rem;
		margin: 0;
	}
	h2 {
		font-size: 1.1rem;
		margin: 0 0 0.5rem;
	}
	.hint {
		opacity: 0.7;
		font-size: 0.85rem;
		margin: 0;
	}
	.card {
		border: 1px solid var(--sx-gray-transparent-dark, rgba(128, 128, 128, 0.3));
		border-radius: 0.5rem;
		padding: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		font-size: 0.9rem;
	}
	input {
		background: var(--sx-input-bg, rgba(128, 128, 128, 0.15));
		border: 1px solid var(--sx-gray-transparent-dark, rgba(128, 128, 128, 0.3));
		border-radius: 0.3rem;
		padding: 0.5rem;
		color: inherit;
		font-size: 1rem;
	}
	form {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
	.button {
		align-self: flex-start;
	}
	.button.active {
		outline: 2px solid var(--sx-orange, orange);
	}
	.detect {
		margin: 0;
		font-size: 0.9rem;
	}
	.error {
		color: #e06c75;
		margin: 0;
	}
	.feed {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
	.post {
		flex-direction: row;
		gap: 0.75rem;
		align-items: flex-start;
	}
	.thumb {
		width: 4.5rem;
		height: 4.5rem;
		object-fit: cover;
		border-radius: 0.3rem;
		flex-shrink: 0;
	}
	.post-body {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		min-width: 0;
	}
	.meta {
		font-size: 0.8rem;
		opacity: 0.7;
	}
	.body {
		margin: 0;
		font-size: 0.9rem;
		opacity: 0.85;
	}
</style>

<svelte:head>
	<title>PieFed PoC — lemmy-front</title>
</svelte:head>

<main class="poc">
	<h1>PieFed Proof of Concept</h1>
	<p class="hint">
		Minimal demo for the PieFed mapping layer. Credentials stay in memory only — nothing is stored or sent anywhere
		except to the instance you enter. Not part of the app.
	</p>

	<section class="card">
		<label>
			Instance
			<input bind:value={instanceInput} placeholder="https://piefed.world" disabled={busy} />
		</label>
		{#if software}
			<p class="detect">
				Detected software: <strong>{software}</strong>
				{#if software === 'lemmy'}(this PoC client speaks PieFed only — try a PieFed instance){/if}
			</p>
		{/if}
	</section>

	{#if !jwt}
		<section class="card">
			<h2>Login</h2>
			<form on:submit|preventDefault={doLogin}>
				<label>
					Username or email
					<input bind:value={username} autocomplete="username" disabled={busy} required />
				</label>
				<label>
					Password
					<input type="password" bind:value={password} autocomplete="current-password" disabled={busy} required />
				</label>
				<button class="button" type="submit" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
			</form>
			<p class="hint">No PieFed account yet? Register on the instance first (e.g. piefed.world).</p>
		</section>
	{:else}
		<section class="card">
			<div class="f-row" style="justify-content: space-between; align-items: center;">
				<h2>{siteName ?? 'Logged in'}</h2>
				<button class="button secondary" on:click={logout}>Log out</button>
			</div>
			<div class="f-row" style="gap: 0.5rem; margin: 0.5rem 0;">
				<button
					class="button secondary"
					class:active={feedType === 'Subscribed'}
					on:click={() => loadFeed('Subscribed')}
				>
					Subscribed
				</button>
				<button class="button secondary" class:active={feedType === 'All'} on:click={() => loadFeed('All')}>All</button>
				<button class="button secondary" on:click={() => loadFeed(feedType)} disabled={busy}>Refresh</button>
			</div>
		</section>

		{#if error}
			<p class="error">{error}</p>
		{/if}

		<section class="feed">
			{#each posts as pv (pv.post.id)}
				<article class="card post">
					{#if pv.post.thumbnail_url}
						<img class="thumb" src={pv.post.thumbnail_url} alt="" loading="lazy" />
					{/if}
					<div class="post-body">
						<strong>{pv.post.name}</strong>
						<span class="meta">
							by {pv.creator.name} in {pv.community.name} · score {pv.counts.score} · {pv.counts.comments} comments
							{#if pv.my_vote}· my vote: {pv.my_vote}{/if}
						</span>
						{#if pv.post.body}
							<p class="body">{pv.post.body.slice(0, 200)}{pv.post.body.length > 200 ? '…' : ''}</p>
						{/if}
					</div>
				</article>
			{:else}
				{#if !busy}<p class="hint">No posts loaded.</p>{/if}
			{/each}
		</section>
	{/if}

	{#if error && !jwt}
		<p class="error">{error}</p>
	{/if}
</main>

<script lang="ts">
	import { onMount } from 'svelte';
	import { detectSoftware, PiefedClient, type Software } from '$lib/piefed/client';
	import type { PostView } from 'lemmy-js-client';

	let instanceInput = 'https://piefed.world';
	let software: Software | null = null;
	let username = '';
	let password = '';
	let jwt: string | undefined;
	let client: PiefedClient | null = null;
	let siteName: string | null = null;
	let posts: PostView[] = [];
	let feedType: 'Subscribed' | 'All' = 'Subscribed';
	let busy = false;
	let error = '';

	onMount(async () => {
		software = await detectSoftware(instanceInput);
	});

	async function doLogin() {
		busy = true;
		error = '';
		try {
			const base = instanceInput.replace(/\/+$/, '');
			software = await detectSoftware(base);
			client = new PiefedClient(base);
			const res = await client.login(username, password);
			jwt = res.jwt;
			password = '';
			const site = await client.getSite();
			siteName = site.site_view.site.name;
			await loadFeed('Subscribed');
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
			jwt = undefined;
		} finally {
			busy = false;
		}
	}

	async function loadFeed(type: 'Subscribed' | 'All') {
		if (!client) return;
		busy = true;
		error = '';
		feedType = type;
		try {
			const res = await client.getPosts({ limit: 20, sort: 'Hot', type_: type });
			posts = res.posts;
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
			// subscribed feed may be empty for new accounts — fall back to All
			if (type === 'Subscribed') {
				try {
					const res = await client.getPosts({ limit: 20, sort: 'Hot', type_: 'All' });
					posts = res.posts;
					feedType = 'All';
					error = '';
				} catch {
					/* keep original error */
				}
			}
		} finally {
			busy = false;
		}
	}

	function logout() {
		jwt = undefined;
		client = null;
		posts = [];
		siteName = null;
		username = '';
	}
</script>
