// the desktop app is a pure shell around the bundled static frontend:
// the web app talks directly to the Lemmy instance API from the webview,
// no tauri commands are needed
use tauri::{WebviewUrl, WebviewWindowBuilder};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
	tauri::Builder::default()
		.plugin(tauri_plugin_notification::init())
		.setup(|app| {
			WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
				.title("lemmy-front")
				.inner_size(1280.0, 800.0)
				.min_inner_size(800.0, 500.0)
				.use_https_scheme(true)
				// borderless: the app draws its own titlebar (WindowControls +
				// drag region) so the window has working close/minimize/maximize
				// on wayland compositors that don't do server-side decorations
				// (niri, gnome)
				.decorations(false)
				.build()?;
			Ok(())
		})
		.run(tauri::generate_context!())
		.expect("error while running the lemmy-front desktop app");
}
