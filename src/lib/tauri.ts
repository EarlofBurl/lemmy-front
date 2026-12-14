// whether the app is running inside the tauri desktop webview
// (as opposed to a normal browser)
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
