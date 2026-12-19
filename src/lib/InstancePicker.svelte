<style lang="scss">
	.instance-picker {
		position: relative;
	}

	.suggestions {
		position: absolute;
		top: 100%;
		left: 0;
		right: 0;
		z-index: 1000;
		margin: 0;
		padding: 0;
		list-style: none;
		max-height: 22rem;
		overflow: auto;
		background-color: var(--sx-gray-800);
		border: 1px solid var(--sx-gray-transparent-light);
		border-radius: 4px;
	}

	.suggestions li {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		padding: 0.5rem 0.75rem;
		cursor: pointer;
	}

	.suggestions li:hover,
	.suggestions li.active {
		background-color: var(--sx-gray-transparent-light);
	}

	.suggestion-name {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.suggestion-url {
		color: var(--sx-gray-transparent-lighter-text);
		font-size: var(--sx-font-size-2);
	}

	.suggestion-users {
		color: var(--sx-gray-transparent-lighter-text);
		font-size: var(--sx-font-size-2);
		white-space: nowrap;
	}

	.suggestion-software {
		min-width: 3.5rem;
		color: var(--sx-gray-transparent-lighter-text);
		font-size: var(--sx-font-size-1);
		font-weight: 600;
		text-transform: uppercase;
	}

	.loading {
		color: var(--sx-gray-transparent-lighter-text);
		font-size: var(--sx-font-size-2);
		padding: 0.5rem 0.75rem;
	}
</style>

<!-- focusin/focusout bubble from the inner input, sheodox's TextInput
     doesn't forward the focus/blur events -->
<div class="instance-picker" on:focusin={onFocusIn} on:focusout={onFocusOut}>
	<TextInput {placeholder} name="instance" bind:value on:keydown={onKeydown}>{label}</TextInput>

	{#if open}
		{#if loading}
			<ul class="suggestions" role="listbox">
				<li class="loading">Loading instance list…</li>
			</ul>
		{:else if filtered.length > 0}
			<ul class="suggestions" role="listbox">
				{#each filtered as suggestion, i (suggestion.url)}
					<li
						role="option"
						class:active={i === activeIndex}
						aria-selected={i === activeIndex}
						on:mousedown|preventDefault={() => select(suggestion)}
						on:mousemove={() => (activeIndex = i)}
					>
						<span class="suggestion-name">{suggestion.name}</span>
						<span class="suggestion-url">{suggestion.url}</span>
						<span class="suggestion-software">{suggestion.software === 'piefed' ? 'PieFed' : 'Lemmy'}</span>
						<span class="suggestion-users">{formatUsers(suggestion)}</span>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</div>

<script lang="ts">
	import { TextInput } from 'sheodox-ui';
	import { getInstanceSuggestions, type InstanceSuggestion } from './instance-suggestions';

	export let value = '';
	export let placeholder = 'Lemmy or PieFed instance, e.g. lemmy.world or piefed.social';
	export let label = 'Instance';

	const MAX_SUGGESTIONS = 50;

	let open = false;
	let loading = false;
	let suggestions: InstanceSuggestion[] = [];
	let activeIndex = -1;

	function onFocusIn() {
		open = true;

		// Ask on every focus; complete results are session-cached, while a
		// partial result gets a short retry window for the failed directory.
		if (!loading) {
			if (suggestions.length === 0) {
				loading = true;
			}
			getInstanceSuggestions()
				.then((loaded) => (suggestions = loaded))
				.finally(() => (loading = false));
		}
	}

	function onFocusOut() {
		open = false;
	}

	$: query = value.toLowerCase().trim();
	// typing always resets the keyboard selection
	$: query && (activeIndex = -1);
	$: filtered =
		query.length === 0
			? suggestions.slice(0, MAX_SUGGESTIONS)
			: suggestions
					.filter(
						(suggestion) =>
							suggestion.url.toLowerCase().includes(query) || suggestion.name.toLowerCase().includes(query)
					)
					.slice(0, MAX_SUGGESTIONS);

	function select(suggestion: InstanceSuggestion) {
		value = suggestion.url;
		open = false;
		activeIndex = -1;
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			if (!open) {
				open = true;
				return;
			}
			if (filtered.length === 0) {
				return;
			}
			if (e.key === 'ArrowDown') {
				activeIndex = (activeIndex + 1) % filtered.length;
			} else {
				activeIndex = activeIndex <= 0 ? filtered.length - 1 : activeIndex - 1;
			}
		} else if (e.key === 'Enter' && open && activeIndex >= 0 && filtered[activeIndex]) {
			e.preventDefault();
			select(filtered[activeIndex]);
		} else if (e.key === 'Escape' && open) {
			open = false;
			activeIndex = -1;
		}
	}

	function formatUsers(suggestion: InstanceSuggestion): string {
		const { users, userCountType } = suggestion;
		const label = userCountType === 'monthly' ? 'MAU' : users === 1 ? 'user' : 'users';
		if (users >= 1000) {
			return `${(users / 1000).toFixed(users >= 10000 ? 0 : 1)}k ${label}`;
		}
		return `${users} ${label}`;
	}
</script>
