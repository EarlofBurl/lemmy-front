import { derived, writable } from 'svelte/store';
import { localStorageBackedStore } from './utils';
import { AlexandriteSettingsDefaults } from './settings-context';
import { findMatchingPreset } from './theme-presets';

// these theme settings are shared across the whole app (including pages
// outside the instance layout like /about or the instance picker), so
// they live here rather than being created inside the instance layout
export const colorScheme = localStorageBackedStore('color-scheme', AlexandriteSettingsDefaults.colorScheme);
export const themeHue = localStorageBackedStore('theme-hue', AlexandriteSettingsDefaults.themeHue);
export const linkHue = localStorageBackedStore('link-hue', AlexandriteSettingsDefaults.linkHue);
export const upvoteHue = localStorageBackedStore('upvote-hue', AlexandriteSettingsDefaults.upvoteHue);
export const downvoteHue = localStorageBackedStore('downvote-hue', AlexandriteSettingsDefaults.downvoteHue);
export const themeSaturation = localStorageBackedStore('theme-saturation', AlexandriteSettingsDefaults.themeSaturation);
export const pureTheme = localStorageBackedStore('pure-theme', AlexandriteSettingsDefaults.pureTheme);

// the theme preset matching the current settings; its background palette
// is applied via a class on the html element (see ThemeController)
export const activeThemePreset = derived(
	[themeHue, themeSaturation, linkHue, upvoteHue, downvoteHue, colorScheme, pureTheme],
	([hue, saturation, link, upvote, downvote, scheme, pure]) =>
		findMatchingPreset({
			themeHue: hue,
			themeSaturation: saturation,
			linkHue: link,
			upvoteHue: upvote,
			downvoteHue: downvote,
			colorScheme: scheme,
			pureTheme: pure
		})
);

// theme CSS variables applied to the document by the ThemeController
export const cssVariables = writable<Record<string, string | number>>({});
