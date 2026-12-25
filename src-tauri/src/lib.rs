mod native_bridge;
mod tray;

use tauri::WindowEvent;
use tauri_plugin_autostart::MacosLauncher;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray::show_main_window(app);
        }));
    }

    builder
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .on_window_event(|window, event| {
            // Keep ScreenMote running quietly in the system tray when closing the onboarding window.
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .setup(|app| {
            tray::init_tray(app.handle())?;

            // Interactive launches reveal the compact onboarding/QR window; login autostart stays in tray.
            let launched_minimized = std::env::args().any(|arg| arg == "--minimized");
            if !launched_minimized {
                tray::show_main_window(app.handle());
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            native_bridge::open_tv_browser,
            native_bridge::open_external_url,
            native_bridge::wake_display,
            native_bridge::get_mdns_info,
            native_bridge::get_platform_info,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ScreenMote desktop application");
}
