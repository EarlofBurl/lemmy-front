<style>
	p {
		margin: 0 0 var(--sx-spacing-3);
		max-width: 75ch;
		line-height: 1.5;
	}
</style>

<Title title="Hotkeys - Help" />

<p>Several hotkeys are available depending on whether the feed or a post has keyboard focus.</p>

<p>
	Actions on the “current post/comment” use the highlighted item. Keyboard navigation highlights and scrolls to items;
	mouse wheel, pointer, and touch input clear the highlight. If nothing is highlighted, navigation starts from the first
	visible item.
</p>

<p>
	You can change these keys in <a href="/{$profile.instance}/settings/shortcuts">Shortcut settings</a>, including keys produced
	by alternate layouts such as Neo2. Markdown editor shortcuts, Ctrl/Cmd+Enter to submit, and lightbox controls are
	separate and cannot be changed here.
</p>

<HotkeyTable caption="Feed hotkeys" hotkeys={feedHotkeys} />
<HotkeyTable caption="When viewing a post/comments" hotkeys={postHotkeys} />

<script lang="ts">
	import Title from '$lib/Title.svelte';
	import HotkeyTable from './HotkeyTable.svelte';
	import { HOTKEY_ACTION_DEFS, formatHotkey, type HotkeyContext, type HotkeyMap } from '$lib/hotkeys';
	import { getSettingsContext } from '$lib/settings-context';
	import { profile } from '$lib/profiles/profiles';

	const { navigationHotkeys } = getSettingsContext();

	function hotkeysFor(context: HotkeyContext, map: HotkeyMap) {
		return HOTKEY_ACTION_DEFS.filter((def) => def.contexts.includes(context)).map((def) => ({
			key: formatHotkey(map[def.id]),
			description: def.help[context] ?? def.label
		}));
	}

	$: feedHotkeys = hotkeysFor('feed', $navigationHotkeys);
	$: postHotkeys = hotkeysFor('post', $navigationHotkeys);
</script>
