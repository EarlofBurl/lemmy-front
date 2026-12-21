// whether the app is running inside the tauri desktop webview
// (as opposed to a normal browser)
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export function loadNotificationPlugin(): Promise<typeof import('@tauri-apps/plugin-notification')> {
	return import('@tauri-apps/plugin-notification');
}

export function loadWindowApi(): Promise<typeof import('@tauri-apps/api/window')> {
	return import('@tauri-apps/api/window');
}
