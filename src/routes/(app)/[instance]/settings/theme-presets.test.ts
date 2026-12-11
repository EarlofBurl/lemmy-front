import { describe, expect, it } from 'vitest';
import { themePresets } from './theme-presets';

describe('theme presets', () => {
	it('has unique names', () => {
		const names = themePresets.map((p) => p.name);
		expect(new Set(names).size).toBe(names.length);
	});

	it('every preset defines all values in valid ranges', () => {
		for (const preset of themePresets) {
			expect(preset.label.length, `${preset.name} label`).toBeGreaterThan(0);
			for (const hue of [preset.themeHue, preset.linkHue, preset.upvoteHue, preset.downvoteHue]) {
				expect(hue, `${preset.name} hue`).toBeGreaterThanOrEqual(0);
				expect(hue, `${preset.name} hue`).toBeLessThanOrEqual(360);
			}
			expect(preset.themeSaturation, `${preset.name} saturation`).toBeGreaterThanOrEqual(0);
			expect(preset.themeSaturation, `${preset.name} saturation`).toBeLessThanOrEqual(5);
			expect(['light', 'dark', null]).toContain(preset.colorScheme);
			expect(typeof preset.pureTheme).toBe('boolean');
		}
	});

	it('contains the curated presets', () => {
		expect(themePresets.map((p) => p.name)).toEqual([
			'alexandrite',
			'gruvbox-dark',
			'gruvbox-light',
			'solarized-light',
			'catppuccin-mocha',
			'sepia'
		]);
	});
});
