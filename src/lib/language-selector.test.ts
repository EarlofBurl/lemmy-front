import { describe, expect, it } from 'vitest';
import { resolveLanguageSelection, shouldAutoResolveLanguage } from './language-selector';

const resolve = (
	selectedLanguage: number | null,
	cachedLanguage: number | null,
	englishLanguageId: number | undefined,
	availableLanguageIds: number[]
) => resolveLanguageSelection({ selectedLanguage, cachedLanguage, englishLanguageId, availableLanguageIds });

describe('shouldAutoResolveLanguage', () => {
	it('never rewrites an explicit parent selection such as comment editing', () => {
		expect(shouldAutoResolveLanguage(true, true, false)).toBe(false);
	});

	it('resolves new composers only after initialization and before manual changes', () => {
		expect(shouldAutoResolveLanguage(false, false, false)).toBe(false);
		expect(shouldAutoResolveLanguage(true, false, false)).toBe(true);
		expect(shouldAutoResolveLanguage(true, false, true)).toBe(false);
	});
});

describe('resolveLanguageSelection', () => {
	it('preserves a valid explicit selection', () => {
		expect(resolve(3, 2, 1, [1, 2, 3])).toBe(3);
	});

	it('selects the only available language even when the saved value is invalid', () => {
		expect(resolve(99, Number.NaN, 1, [2])).toBe(2);
	});

	it('uses a valid cached language before the English default', () => {
		expect(resolve(null, 3, 1, [1, 2, 3])).toBe(3);
	});

	it('falls back to English when the cached language is unavailable', () => {
		expect(resolve(null, 99, 1, [1, 2, 3])).toBe(1);
	});

	it('uses the first available language when no preferred value is valid', () => {
		expect(resolve(null, Number.NaN, 99, [2, 3])).toBe(2);
	});

	it('does not erase a selection while the available list is temporarily empty', () => {
		expect(resolve(3, 2, 1, [])).toBe(3);
		expect(resolve(null, 2, 1, [])).toBeNull();
	});
});
