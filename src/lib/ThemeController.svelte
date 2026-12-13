<script lang="ts">
	// Applies the user's theme on every page of the app (mounted in the root
	// layout), including pages outside the instance layout like /about or the
	// instance picker. Without this those pages fall back to the system color
	// scheme and lose the theme presets, which made the header look missing.
	import { onDestroy, onMount } from 'svelte';
	import { getSxColorSchemeContext } from 'sheodox-ui';
	import {
		activeThemePreset,
		colorScheme,
		cssVariables,
		downvoteHue,
		linkHue,
		pureTheme,
		themeHue,
		themeSaturation,
		upvoteHue
	} from '$lib/theme-stores';
	import { themePresets } from '$lib/theme-presets';

	const sxColorScheme = getSxColorSchemeContext();

	// make sheodox-ui follow the user's chosen light/dark scheme (null = system)
	$: $sxColorScheme = $colorScheme;

	// theme colors become CSS variables on the document
	$: applyThemeVars($themeHue, $linkHue, $upvoteHue, $downvoteHue, $themeSaturation);

	function applyThemeVars(grayHue: number, link: number, upvote: number, downvote: number, saturation: number) {
		cssVariables.update((vars) => ({
			...vars,
			'--sxo-hue-gray': grayHue,
			'--sxo-hue-link': link,
			'--upvote-hue': upvote,
			'--downvote-hue': downvote,
			'--sxo-hue-gray-saturation-strength': saturation
		}));
	}

	const styleId = 'alexandrite-style-overrides';
	let unsubs: (() => void)[] = [];

	onMount(() => {
		unsubs.push(
			cssVariables.subscribe((vars) => {
				let style = document.getElementById(styleId);
				if (!style) {
					style = document.createElement('style');
					style.id = styleId;
					document.head.appendChild(style);
				}

				const rules = [];

				for (const [varName, val] of Object.entries(vars)) {
					rules.push(`${varName}: ${val};`);
				}

				style.textContent = `:root { ${rules.join('\n')} }`;
			}),
			pureTheme.subscribe((pure) => {
				document.documentElement.classList.toggle('pure-theme', pure);
			}),
			activeThemePreset.subscribe((preset) => {
				// toggle the active preset's class on the html element so the
				// background palette overrides in styles.scss apply everywhere
				for (const themePreset of themePresets) {
					document.documentElement.classList.toggle(
						`theme-preset-${themePreset.name}`,
						preset?.name === themePreset.name && themePreset.name !== 'alexandrite'
					);
				}
			})
		);
	});

	onDestroy(() => {
		unsubs.forEach((unsub) => unsub());
		unsubs = [];
		document.getElementById(styleId)?.remove();
	});
</script>
