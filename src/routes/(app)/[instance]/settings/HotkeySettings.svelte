<style>
	.hotkey-settings {
		display: flex;
		flex-direction: column;
		gap: var(--sx-spacing-3);
		width: 100%;
	}
	.hotkey-help {
		margin: 0;
		max-width: 70ch;
		color: var(--sx-gray-transparent-lighter-text);
		font-size: var(--sx-font-size-2);
		line-height: 1.5;
	}
	.hotkey-list {
		display: flex;
		flex-direction: column;
		width: 100%;
	}
	.hotkey-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sx-spacing-4);
		padding: var(--sx-spacing-2) 0;
		border-bottom: 1px solid var(--sx-gray-transparent-dark);
	}
	.hotkey-description {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		min-width: 0;
	}
	.hotkey-description span,
	.hotkey-description small {
		color: var(--sx-gray-transparent-lighter-text);
		font-size: var(--sx-font-size-1);
	}
	.hotkey-button {
		flex-shrink: 0;
		min-width: 7rem;
		font-family: monospace;
	}
	.hotkey-button.capturing {
		outline: 2px solid var(--sx-input-focus-color);
		outline-offset: 2px;
	}
	.hotkey-error {
		margin: 0;
		color: var(--sx-red-400);
		font-size: var(--sx-font-size-2);
	}
	.hotkey-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sx-spacing-2);
	}
	@media (max-width: 500px) {
		.hotkey-row {
			align-items: flex-start;
			flex-direction: column;
			gap: var(--sx-spacing-2);
		}
		.hotkey-button {
			align-self: stretch;
		}
	}
</style>

<Fieldset legend="Keyboard shortcuts">
	<div class="hotkey-settings">
		<p class="hotkey-help">
			Keys use the character produced by your keyboard layout, so Neo2 layers work. Shortcuts apply while the feed or
			post has keyboard focus. Markdown editor shortcuts, Ctrl/Cmd+Enter to submit, and lightbox controls are not
			changed here.
		</p>

		<div class="hotkey-list">
			{#each HOTKEY_ACTION_DEFS as def (def.id)}
				<div class="hotkey-row">
					<div class="hotkey-description">
						<strong>{def.label}</strong>
						<span>{formatHotkeyContexts(def)}</span>
						{#if !hotkeyEquals($navigationHotkeys[def.id], DEFAULT_HOTKEY_MAP[def.id])}
							<small>Default: {formatHotkey(DEFAULT_HOTKEY_MAP[def.id])}</small>
						{/if}
					</div>
					<button
						type="button"
						class="button secondary hotkey-button"
						class:capturing={capturing === def.id}
						aria-pressed={capturing === def.id}
						aria-label={`${def.label}: ${formatHotkey($navigationHotkeys[def.id])}. Activate to change.`}
						on:click={() => toggleCapture(def.id)}
						on:keydown={(event) => onCaptureKeydown(event, def.id)}
						on:blur={cancelCapture}
					>
						{capturing === def.id ? 'Press a key…' : formatHotkey($navigationHotkeys[def.id])}
					</button>
				</div>
			{/each}
		</div>

		{#if captureError}
			<p class="hotkey-error" role="alert">{captureError}</p>
		{/if}

		<div class="hotkey-actions">
			<button type="button" class="button secondary" on:click={resetDefaults}>Reset to defaults</button>
			{#if capturing}
				<button type="button" class="button secondary" on:click={cancelCapture}>Cancel capture</button>
			{/if}
		</div>
	</div>
</Fieldset>

<script lang="ts">
	import { Fieldset } from 'sheodox-ui';
	import {
		DEFAULT_HOTKEY_MAP,
		HOTKEY_ACTION_DEFS,
		defaultHotkeyMap,
		findHotkeyConflicts,
		formatHotkey,
		formatHotkeyContexts,
		hotkeyEquals,
		hotkeyFromEvent,
		isReservedHotkey,
		type HotkeyAction,
		type HotkeyBinding,
		type HotkeyMap
	} from '$lib/hotkeys';
	import { getSettingsContext } from '$lib/settings-context';

	const { navigationHotkeys } = getSettingsContext();
	let capturing: HotkeyAction | null = null;
	let captureError = '';

	function actionLabel(id: HotkeyAction): string {
		return HOTKEY_ACTION_DEFS.find((def) => def.id === id)?.label ?? id;
	}

	function toggleCapture(id: HotkeyAction) {
		capturing = capturing === id ? null : id;
		captureError = '';
	}

	function cancelCapture() {
		capturing = null;
		captureError = '';
	}

	function conflictMessage(map: HotkeyMap, binding: HotkeyBinding, action: HotkeyAction): string {
		const conflict = findHotkeyConflicts(map)[0];
		if (!conflict) {
			return '';
		}
		const other = conflict.actions.find((id) => id !== action) ?? conflict.actions[0];
		return `${formatHotkey(binding)} is already assigned to “${actionLabel(other)}” in the ${
			conflict.context
		} context.`;
	}

	function onCaptureKeydown(event: KeyboardEvent, id: HotkeyAction) {
		if (capturing !== id) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		if (event.repeat) {
			return;
		}

		const binding = hotkeyFromEvent(event);
		if (!binding) {
			captureError = 'Modifier-only, dead, and composing keys cannot be assigned. Press another key.';
			return;
		}
		if (isReservedHotkey(binding)) {
			captureError = `${formatHotkey(binding)} is reserved for the Markdown editor or comment submission.`;
			return;
		}

		const candidate = { ...$navigationHotkeys, [id]: binding };
		const conflict = conflictMessage(candidate, binding, id);
		if (conflict) {
			captureError = conflict;
			return;
		}

		navigationHotkeys.set(candidate);
		capturing = null;
		captureError = '';
	}

	function resetDefaults() {
		navigationHotkeys.set(defaultHotkeyMap());
		cancelCapture();
	}
</script>
