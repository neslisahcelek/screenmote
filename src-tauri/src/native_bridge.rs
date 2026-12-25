use serde::Serialize;
use tauri::{AppHandle, Runtime};
use tauri_plugin_opener::OpenerExt;

pub const DEFAULT_SERVER_PORT: u16 = 3100;
pub const MDNS_HOSTNAME: &str = "screenmote.local";
pub const MANAGE_LICENSE_URL: &str = "https://screenmote.com/account";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MdnsInfo {
    pub hostname: String,
    pub system_hostname: String,
    pub tv_url: String,
    pub remote_url: String,
    pub port: u16,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformCapabilities {
    pub os: &'static str,
    pub arch: &'static str,
    pub default_port: u16,
    pub mdns_hostname: &'static str,
    pub preserves_default_browser_profile: bool,
}

pub fn effective_port(port: Option<u16>) -> u16 {
    port.filter(|&p| p >= 1024).unwrap_or(DEFAULT_SERVER_PORT)
}

pub fn tv_url(port: Option<u16>) -> String {
    format!("http://localhost:{}", effective_port(port))
}

pub fn manage_license_url() -> &'static str {
    MANAGE_LICENSE_URL
}

/// Validates that a URL is safe to hand off to the OS default browser.
/// Strictly permits HTTPS URLs and local ScreenMote HTTP origins only.
pub fn is_allowed_url(raw_url: &str) -> bool {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() || trimmed.len() > 2048 {
        return false;
    }
    if trimmed.bytes().any(|b| b < 0x20 || b == 0x7f) {
        return false;
    }

    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("https://") {
        return trimmed.len() > "https://".len();
    }

    let allowed_local_prefixes = [
        "http://localhost:",
        "http://localhost/",
        "http://127.0.0.1:",
        "http://127.0.0.1/",
        "http://screenmote.local:",
        "http://screenmote.local/",
    ];

    allowed_local_prefixes
        .iter()
        .any(|prefix| lower.starts_with(prefix))
        || lower == "http://localhost"
        || lower == "http://127.0.0.1"
        || lower == "http://screenmote.local"
}

/// Opens a validated URL in the user's personal default system browser.
/// Never overrides the browser's user profile directory and never terminates running browser processes.
pub fn open_url_in_default_browser<R: Runtime>(
    app: &AppHandle<R>,
    url: &str,
) -> Result<(), String> {
    let trimmed = url.trim();
    if !is_allowed_url(trimmed) {
        return Err("Blocked disallowed or malformed URL".to_string());
    }

    app.opener()
        .open_url(trimmed, None::<&str>)
        .map_err(|err| format!("Failed to open URL in default browser: {err}"))
}

/// Wakes an idle or blanked HDMI display using native OS power APIs.
#[cfg(target_os = "windows")]
pub fn wake_display_native() -> Result<(), String> {
    use windows::Win32::System::Power::{
        SetThreadExecutionState, ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_MOUSE, MOUSEEVENTF_MOVE, MOUSEINPUT,
    };

    unsafe {
        let prev = SetThreadExecutionState(ES_DISPLAY_REQUIRED | ES_SYSTEM_REQUIRED);
        if prev.0 == 0 {
            return Err("SetThreadExecutionState failed while waking display".to_string());
        }

        // Send a zero-delta relative mouse event to nudge the display out of standby without moving the cursor.
        let input = INPUT {
            r#type: INPUT_MOUSE,
            Anonymous: INPUT_0 {
                mi: MOUSEINPUT {
                    dx: 0,
                    dy: 0,
                    mouseData: 0,
                    dwFlags: MOUSEEVENTF_MOVE,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };

        let sent = SendInput(&[input], std::mem::size_of::<INPUT>() as i32);
        if sent == 0 {
            return Err("SendInput failed while waking display".to_string());
        }
    }

    Ok(())
}

#[cfg(target_os = "macos")]
pub fn wake_display_native() -> Result<(), String> {
    std::process::Command::new("caffeinate")
        .args(["-u", "-t", "2"])
        .spawn()
        .map_err(|err| format!("Failed to spawn caffeinate to wake display: {err}"))?;

    Ok(())
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
pub fn wake_display_native() -> Result<(), String> {
    Ok(())
}

#[cfg(target_os = "windows")]
fn resolve_system_hostname() -> String {
    std::env::var("COMPUTERNAME")
        .ok()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "screenmote".to_string())
}

#[cfg(target_os = "macos")]
fn resolve_system_hostname() -> String {
    std::process::Command::new("scutil")
        .args(["--get", "LocalHostName"])
        .output()
        .ok()
        .filter(|output| output.status.success())
        .and_then(|output| String::from_utf8(output.stdout).ok())
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "screenmote".to_string())
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
fn resolve_system_hostname() -> String {
    std::env::var("HOSTNAME")
        .ok()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "screenmote".to_string())
}

pub fn get_mdns_info_native(port: Option<u16>) -> MdnsInfo {
    let resolved_port = effective_port(port);
    MdnsInfo {
        hostname: MDNS_HOSTNAME.to_string(),
        system_hostname: resolve_system_hostname(),
        tv_url: format!("http://localhost:{resolved_port}"),
        remote_url: format!("http://{MDNS_HOSTNAME}:{resolved_port}/remote"),
        port: resolved_port,
    }
}

#[tauri::command]
pub fn open_tv_browser(app: AppHandle, port: Option<u16>) -> Result<String, String> {
    let _ = wake_display_native();
    let url = tv_url(port);
    open_url_in_default_browser(&app, &url)?;
    Ok(url)
}

#[tauri::command]
pub fn open_external_url(app: AppHandle, url: String) -> Result<(), String> {
    open_url_in_default_browser(&app, &url)
}

#[tauri::command]
pub fn wake_display() -> Result<(), String> {
    wake_display_native()
}

#[tauri::command]
pub fn get_mdns_info(port: Option<u16>) -> MdnsInfo {
    get_mdns_info_native(port)
}

#[tauri::command]
pub fn get_platform_info() -> PlatformCapabilities {
    PlatformCapabilities {
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        default_port: DEFAULT_SERVER_PORT,
        mdns_hostname: MDNS_HOSTNAME,
        preserves_default_browser_profile: true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allows_safe_local_and_https_urls() {
        assert!(is_allowed_url("http://localhost:3100"));
        assert!(is_allowed_url("http://127.0.0.1:3100/remote"));
        assert!(is_allowed_url("http://screenmote.local:3100/remote"));
        assert!(is_allowed_url("https://screenmote.com/account"));
    }

    #[test]
    fn blocks_unsafe_url_schemes_and_control_chars() {
        assert!(!is_allowed_url("javascript:alert(1)"));
        assert!(!is_allowed_url("file:///etc/passwd"));
        assert!(!is_allowed_url("http://example.com"));
        assert!(!is_allowed_url("https://screenmote.com\r\nX-Injected: 1"));
        assert!(!is_allowed_url(""));
    }

    #[test]
    fn builds_default_mdns_info_on_port_3100() {
        let info = get_mdns_info_native(None);
        assert_eq!(info.port, 3100);
        assert_eq!(info.hostname, "screenmote.local");
        assert_eq!(info.tv_url, "http://localhost:3100");
        assert_eq!(info.remote_url, "http://screenmote.local:3100/remote");
    }
}
