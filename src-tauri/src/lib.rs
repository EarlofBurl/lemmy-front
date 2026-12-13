// the desktop app is a pure shell around the bundled static frontend:
// the web app talks directly to the Lemmy instance API from the webview,
// no tauri commands are needed
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
	tauri::Builder::default()
		.run(tauri::generate_context!())
		.expect("error while running the lemmy-front desktop app");
}
