export function shouldAutoResolveLanguage(
	initialized: boolean,
	hasExplicitSelection: boolean,
	userChangedSelection: boolean
) {
	return initialized && !hasExplicitSelection && !userChangedSelection;
}

interface LanguageSelection {
	selectedLanguage: number | null;
	cachedLanguage: number | null;
	englishLanguageId: number | undefined;
	availableLanguageIds: number[];
}

export function resolveLanguageSelection({
	selectedLanguage,
	cachedLanguage,
	englishLanguageId,
	availableLanguageIds
}: LanguageSelection): number | null {
	const available = [...new Set(availableLanguageIds.filter((id) => Number.isInteger(id)))];

	// A temporarily empty list must not erase a valid selection while site data refreshes.
	if (available.length === 0) {
		return selectedLanguage;
	}
	if (available.length === 1) {
		return available[0];
	}

	for (const candidate of [selectedLanguage, cachedLanguage, englishLanguageId]) {
		if (candidate !== null && candidate !== undefined && available.includes(candidate)) {
			return candidate;
		}
	}

	return available[0];
}
