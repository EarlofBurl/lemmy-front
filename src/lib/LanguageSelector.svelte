<select aria-label="language" name="languageId" required bind:value={selectedLanguage} on:change={saveSelectedLanguage}>
	{#each discussionLanguages as lang}
		<option value={lang.id}>{lang.name}</option>
	{/each}
</select>

<script lang="ts">
	import { onMount } from 'svelte';
	import { getAppContext } from './app-context';
	import { resolveLanguageSelection, shouldAutoResolveLanguage } from './language-selector';

	export let selectedLanguage: number | null = null;
	export let validDiscussionLanguages: number[] | undefined;

	$: languages =
		// if a community doesn't specify any languages, assume all
		validDiscussionLanguages && validDiscussionLanguages.length > 0
			? validDiscussionLanguages
			: $siteMeta.discussion_languages;

	// filter what's valid for the community further down to what the user says they chat in
	$: userDiscussionLanguages =
		($siteMeta.my_user?.discussion_languages.length ?? 0) > 0
			? languages.filter((langId) => $siteMeta.my_user?.discussion_languages.includes(langId))
			: languages;

	$: discussionLanguages = $siteMeta.all_languages.filter((lang) => userDiscussionLanguages.includes(lang.id));

	const languageCacheKey = 'editor-language';
	const { siteMeta } = getAppContext();
	// assume english, Alexandrite isn't translated yet anyway
	$: englishLanguageId = $siteMeta.all_languages.find(({ code }) => code === 'en')?.id;

	let cachedLanguage: number | null = null;
	let initialized = false;
	// A non-null initial value is controlled by the parent (notably when editing a comment).
	const hasExplicitSelection = selectedLanguage !== null;
	let userChangedSelection = false;

	$: availableLanguageIds = discussionLanguages.map((lang) => lang.id);
	$: if (shouldAutoResolveLanguage(initialized, hasExplicitSelection, userChangedSelection)) {
		const resolved = resolveLanguageSelection({
			selectedLanguage,
			cachedLanguage,
			englishLanguageId,
			availableLanguageIds
		});
		if (resolved !== selectedLanguage) {
			selectedLanguage = resolved;
		}
	}

	onMount(() => {
		const cached = localStorage?.getItem(languageCacheKey);
		cachedLanguage = cached ? Number(cached) : null;
		initialized = true;
	});

	function saveSelectedLanguage() {
		userChangedSelection = true;
		cachedLanguage = selectedLanguage;
		localStorage.setItem(languageCacheKey, '' + selectedLanguage);
	}
</script>
