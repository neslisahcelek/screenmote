use tauri::{
    menu::{CheckMenuItem, CheckMenuItemBuilder, Menu, MenuItemBuilder, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, Runtime,
};
use tauri_plugin_autostart::ManagerExt;

use crate::native_bridge;

const TRAY_ID: &str = "screenmote-tray";
const ID_OPEN_TV: &str = "open_tv";
const ID_SHOW_QR: &str = "show_qr";
const ID_AUTOSTART: &str = "toggle_autostart";
const ID_MANAGE_LICENSE: &str = "manage_license";
const ID_QUIT: &str = "quit";

pub fn show_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

pub fn init_tray<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let autostart_enabled = app.autolaunch().is_enabled().unwrap_or(false);

    let open_tv_item = MenuItemBuilder::with_id(ID_OPEN_TV, "Open ScreenMote TV").build(app)?;
    let show_qr_item = MenuItemBuilder::with_id(ID_SHOW_QR, "Show Phone QR Code").build(app)?;
    let sep_primary = PredefinedMenuItem::separator(app)?;
    let autostart_item = CheckMenuItemBuilder::with_id(ID_AUTOSTART, "Start at Login")
        .checked(autostart_enabled)
        .build(app)?;
    let manage_license_item =
        MenuItemBuilder::with_id(ID_MANAGE_LICENSE, "Manage Pro License").build(app)?;
    let sep_footer = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItemBuilder::with_id(ID_QUIT, "Quit ScreenMote").build(app)?;

    let menu = Menu::with_items(
        app,
        &[
            &open_tv_item,
            &show_qr_item,
            &sep_primary,
            &autostart_item,
            &manage_license_item,
            &sep_footer,
            &quit_item,
        ],
    )?;

    let autostart_menu_handle: CheckMenuItem<R> = autostart_item.clone();

    let mut tray_builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("ScreenMote — Local Smart TV Controller")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            ID_OPEN_TV => {
                let _ = native_bridge::wake_display_native();
                let url = native_bridge::tv_url(None);
                let _ = native_bridge::open_url_in_default_browser(app, &url);
            }
            ID_SHOW_QR => {
                show_main_window(app);
                let _ = app.emit("screenmote://show-qr", ());
            }
            ID_AUTOSTART => {
                let manager = app.autolaunch();
                let currently_enabled = manager.is_enabled().unwrap_or(false);
                let toggle_result = if currently_enabled {
                    manager.disable()
                } else {
                    manager.enable()
                };
                let next_state = match toggle_result {
                    Ok(()) => !currently_enabled,
                    Err(_) => currently_enabled,
                };
                let _ = autostart_menu_handle.set_checked(next_state);
            }
            ID_MANAGE_LICENSE => {
                let url = native_bridge::manage_license_url();
                let _ = native_bridge::open_url_in_default_browser(app, url);
            }
            ID_QUIT => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        tray_builder = tray_builder.icon(icon.clone());
    }

    tray_builder.build(app)?;
    Ok(())
}
