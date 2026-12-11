export interface ThemePreset {
	name: string;
	label: string;
	// hue of the grays, 0..360
	themeHue: number;
	// saturation multiplier of the grays, 0..5 (1 is the default look)
	themeSaturation: number;
	linkHue: number;
	upvoteHue: number;
	downvoteHue: number;
	colorScheme: 'light' | 'dark' | null;
	pureTheme: boolean;
}

export interface ThemePresetValues {
	themeHue: number;
	themeSaturation: number;
	linkHue: number;
	upvoteHue: number;
	downvoteHue: number;
	colorScheme: 'light' | 'dark' | null;
	pureTheme: boolean;
}

// the preset matching the given settings, or undefined for custom values
export function findMatchingPreset(values: ThemePresetValues): ThemePreset | undefined {
	return themePresets.find(
		(preset) =>
			values.themeHue === preset.themeHue &&
			values.themeSaturation === preset.themeSaturation &&
			values.linkHue === preset.linkHue &&
			values.upvoteHue === preset.upvoteHue &&
			values.downvoteHue === preset.downvoteHue &&
			values.colorScheme === preset.colorScheme &&
			values.pureTheme === preset.pureTheme
	);
}

// curated presets for the hue/saturation theming system; the palette of
// well-known color schemes is approximated via the theme hue and
// saturation, so the UI stays recognizably Alexandrite
export const themePresets: ThemePreset[] = [
	{
		name: 'alexandrite',
		label: 'Alexandrite (default)',
		themeHue: 280,
		themeSaturation: 1,
		linkHue: 197,
		upvoteHue: 298,
		downvoteHue: 212,
		colorScheme: null,
		pureTheme: false
	},
	{
		// warm brown-orange grays, yellow upvotes, aqua links
		name: 'gruvbox-dark',
		label: 'Gruvbox Dark',
		themeHue: 25,
		themeSaturation: 1.4,
		linkHue: 178,
		upvoteHue: 43,
		downvoteHue: 5,
		colorScheme: 'dark',
		pureTheme: false
	},
	{
		// warm cream grays, orange upvotes, dark teal links
		name: 'gruvbox-light',
		label: 'Gruvbox Light',
		themeHue: 40,
		themeSaturation: 1.4,
		linkHue: 190,
		upvoteHue: 25,
		downvoteHue: 5,
		colorScheme: 'light',
		pureTheme: false
	},
	{
		// the classic warm, very desaturated reading theme with blue links
		name: 'solarized-light',
		label: 'Solarized Light',
		themeHue: 45,
		themeSaturation: 0.35,
		linkHue: 205,
		upvoteHue: 18,
		downvoteHue: 1,
		colorScheme: 'light',
		pureTheme: false
	},
	{
		// cool dark blue-violet grays, blue links, green upvotes
		name: 'catppuccin-mocha',
		label: 'Catppuccin Mocha',
		themeHue: 240,
		themeSaturation: 1.1,
		linkHue: 217,
		upvoteHue: 115,
		downvoteHue: 343,
		colorScheme: 'dark',
		pureTheme: false
	},
	{
		// warm, barely tinted paper look for long reading sessions
		name: 'sepia',
		label: 'Sepia',
		themeHue: 35,
		themeSaturation: 0.3,
		linkHue: 205,
		upvoteHue: 30,
		downvoteHue: 0,
		colorScheme: 'light',
		pureTheme: false
	}
];
