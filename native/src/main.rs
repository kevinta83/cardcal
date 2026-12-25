// MeishiDesk cho Windows: khung cửa sổ, khay hệ thống, phím tắt, nép cạnh màn hình, tự cập nhật.
// Giao diện và dữ liệu nằm ở trang web, nên sửa tính năng không cần cài lại bản này.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::{collections::HashMap, fs, path::PathBuf, str::FromStr, sync::{atomic::{AtomicU64, Ordering::SeqCst}, Mutex}, time::Duration};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    webview::NewWindowResponse,
    AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, RunEvent, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_global_shortcut::{GlobalShortcutExt as _, Shortcut, ShortcutState};
use tauri_plugin_notification::NotificationExt as _;
use tauri_plugin_opener::OpenerExt as _;
use tauri_plugin_updater::UpdaterExt as _;

const SITE: &str = "https://kevinta83.github.io/cardcal/";
const PAGE: &str = "https://kevinta83.github.io/cardcal/desktop/index.html";
const POPUP: (f64, f64) = (400.0, 740.0);
const TONGUE: (f64, f64) = (62.0, 210.0);
const GAP: f64 = 12.0;
// Chạy nền vẫn đồng bộ và nhắc giờ đúng lúc: không để WebView2 làm chậm trang đang ẩn
const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows";

/// Phần cài đặt mà trang web gửi sang (desktop/shell.js), được ghi lại để dùng ngay khi khởi động.
#[derive(Clone, Serialize, Deserialize)]
#[serde(default)]
struct Cfg {
    keys: HashMap<String, String>,
    top: bool,
    autotuck: bool,
    side: String,
    lang: String,
    tucked: bool,
    /// Các cài đặt chỉ trang web hiểu: giữ nguyên để trả lại khi bộ nhớ của trang bị xoá.
    #[serde(flatten)]
    web: serde_json::Map<String, serde_json::Value>,
}

impl Default for Cfg {
    fn default() -> Self {
        let keys = [("popup", "Ctrl+Alt+7"), ("tuck", "Ctrl+Alt+8"), ("full", "Ctrl+Alt+9"), ("chat", "Ctrl+Alt+C"), ("note", "Ctrl+Alt+N"), ("find", "Ctrl+Alt+F"), ("top", "Ctrl+Alt+T")];
        Cfg { keys: keys.iter().map(|(a, b)| (a.to_string(), b.to_string())).collect(), top: false, autotuck: false, side: "right".into(), lang: "vi".into(), tucked: false, web: Default::default() }
    }
}

struct Shared(Mutex<Cfg>);
/// Tên các phím tắt mà app khác đang giữ.
struct Busy(Mutex<Vec<String>>);

fn cfg(app: &AppHandle) -> Cfg {
    app.state::<Shared>().0.lock().unwrap().clone()
}

fn cfg_file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("shell.json"))
}

fn save(app: &AppHandle, c: Cfg) {
    if let Some(f) = cfg_file(app) {
        let _ = f.parent().map(fs::create_dir_all);
        let _ = fs::write(f, serde_json::to_vec(&c).unwrap_or_default());
    }
    *app.state::<Shared>().0.lock().unwrap() = c;
}

fn say(lang: &str, vi: &'static str, en: &'static str, ja: &'static str) -> &'static str {
    match lang {
        "en" => en,
        "ja" => ja,
        _ => vi,
    }
}

/// Đăng nhập Google mở trong app; mọi liên kết khác mở bằng trình duyệt, thư hoặc điện thoại của máy.
fn inside(url: &Url) -> bool {
    url.as_str().starts_with(SITE) || url.host_str() == Some("accounts.google.com") || matches!(url.scheme(), "about" | "blob" | "data")
}

fn outside(app: &AppHandle, url: &Url) {
    if matches!(url.scheme(), "https" | "http" | "mailto" | "tel") {
        let _ = app.opener().open_url(url.as_str(), None::<&str>);
    }
}

fn window(app: &AppHandle, label: &str, url: String) -> tauri::Result<WebviewWindow> {
    let (nav, new) = (app.clone(), app.clone());
    let b = WebviewWindowBuilder::new(app, label, WebviewUrl::External(url.parse().expect("url")))
        .title("MeishiDesk")
        .additional_browser_args(BROWSER_ARGS)
        .disable_drag_drop_handler() // để trang tự nhận file kéo thả
        .on_navigation(move |u| {
            if !inside(u) {
                outside(&nav, u);
            }
            inside(u)
        })
        .on_new_window(move |u, _| {
            if inside(&u) {
                return NewWindowResponse::Allow;
            }
            outside(&new, &u);
            NewWindowResponse::Deny
        });
    if label == "popup" {
        b.inner_size(POPUP.0, POPUP.1).decorations(false).transparent(true).shadow(false).resizable(false).maximizable(false).skip_taskbar(true).visible(false).build()
    } else {
        b.inner_size(1440.0, 900.0).min_inner_size(1080.0, 660.0).center().build()
    }
}

fn full(app: &AppHandle, page: &str) {
    if let Some(w) = app.get_webview_window("full") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        if !page.is_empty() {
            let _ = app.emit("go", page);
        }
    } else if let Err(e) = window(app, "full", format!("{PAGE}#{page}")) {
        eprintln!("full: {e}");
    }
}

/// Số thứ tự của lần đặt chỗ mới nhất: lần cũ còn đang trượt thì dừng, không kéo Popup về chỗ cũ.
static TURN: AtomicU64 = AtomicU64::new(0);

/// Đặt Popup vào góc màn hình, hoặc nép vào cạnh chỉ còn cái lưỡi. `slide` = trượt vào từ mép.
fn place(w: &WebviewWindow, c: &Cfg, slide: bool) {
    let Ok(Some(m)) = w.current_monitor().map(|m| m.or(w.primary_monitor().ok().flatten())) else { return };
    let (area, k) = (m.work_area(), m.scale_factor());
    let (aw, ah) = (area.size.width as f64 / k, area.size.height as f64 / k);
    let (ax, ay) = (area.position.x as f64 / k, area.position.y as f64 / k);
    let (lw, lh) = if c.tucked { TONGUE } else { (POPUP.0, POPUP.1.min(ah - 2.0 * GAP)) };
    let y = if c.tucked { ay + (ah - lh) / 2.0 } else { ay + ah - lh - GAP };
    let gap = if c.tucked { 0.0 } else { GAP };
    let left = c.side == "left";
    let x = if left { ax + gap } else { ax + aw - lw - gap };
    let from = if left { ax - lw * 0.6 } else { ax + aw - lw * 0.4 };
    let put = move |w: &WebviewWindow, x: f64| {
        let _ = w.set_position(PhysicalPosition::new((x * k).round() as i32, (y * k).round() as i32));
    };
    let size = LogicalSize::new(lw, lh);
    let _ = w.set_size(size);
    let _ = w.set_always_on_top(c.top || c.tucked);
    let turn = TURN.fetch_add(1, SeqCst) + 1;
    put(w, if slide { from } else { x });
    let w = w.clone();
    std::thread::spawn(move || {
        for i in 1..=(if slide { 12 } else { 0 }) {
            if TURN.load(SeqCst) != turn {
                return;
            }
            let t = 1.0 - (1.0 - i as f64 / 12.0).powi(3);
            put(&w, from + (x - from) * t);
            std::thread::sleep(Duration::from_millis(12));
        }
        // Windows có lúc bỏ qua lệnh đổi cỡ (vừa bật máy, đổi màn hình có độ phóng khác): xem lại cỡ thật, sai thì đặt lại
        for wait in [120, 400, 1200] {
            std::thread::sleep(Duration::from_millis(wait));
            if TURN.load(SeqCst) != turn {
                return;
            }
            let Ok(s) = w.inner_size() else { return };
            if (s.width as f64 - lw * k).abs() > 3.0 || (s.height as f64 - lh * k).abs() > 3.0 {
                let _ = w.set_size(size);
                put(&w, x);
            }
        }
    });
}

fn set_tucked(app: &AppHandle, on: bool) {
    let mut c = cfg(app);
    c.tucked = on;
    save(app, c.clone());
    if let Some(w) = app.get_webview_window("popup") {
        place(&w, &c, true);
        let _ = w.show();
        if !on {
            front(&w, &c);
        }
    }
}

/// Đưa Popup lên trước mọi cửa sổ, kể cả cửa sổ lớn đang phóng to.
fn front(w: &WebviewWindow, c: &Cfg) {
    let _ = w.set_always_on_top(true);
    let _ = w.set_focus();
    let _ = w.set_always_on_top(c.top || c.tucked);
}

/// Nút Popup và Thu gọn ở cửa sổ lớn: chuyển hẳn sang Popup, cửa sổ lớn xuống thanh tác vụ.
fn minimize_full(app: &AppHandle, min: Option<bool>) {
    if let (Some(true), Some(w)) = (min, app.get_webview_window("full")) {
        let _ = w.minimize();
    }
}

/// Hiện Popup và báo cho trang mở đúng tab ("open" = tab đang dùng).
fn popup(app: &AppHandle, tab: &str) {
    let hidden = app.get_webview_window("popup").is_some_and(|w| !w.is_visible().unwrap_or(false));
    if hidden || cfg(app).tucked {
        set_tucked(app, false);
    } else if let Some(w) = app.get_webview_window("popup") {
        front(&w, &cfg(app));
    }
    let _ = app.emit("popup", tab);
}

/// `front` = Popup đang bị cửa sổ khác che thì đưa lên trước thay vì ẩn (bấm ở khay thì Popup luôn mất tiêu điểm nên không xét).
fn toggle_popup(app: &AppHandle, front: bool) {
    let Some(w) = app.get_webview_window("popup") else { return };
    if w.is_visible().unwrap_or(false) && !cfg(app).tucked && !(front && !w.is_focused().unwrap_or(true)) {
        let _ = w.hide();
    } else {
        popup(app, "open");
    }
}

fn run_key(app: &AppHandle, name: &str) {
    match name {
        "popup" => toggle_popup(app, true),
        "tuck" if cfg(app).tucked => popup(app, "open"),
        "tuck" => {
            let _ = app.emit("popup", "tuck");
            set_tucked(app, true);
        }
        "full" => full(app, ""),
        "chat" => popup(app, "chat"),
        "note" => popup(app, "newnote"),
        "find" => popup(app, "con"),
        "top" => {
            let _ = app.emit("popup", "top");
        }
        _ => {}
    }
}

/// Đăng ký lại toàn bộ phím tắt; trả về tên các phím mà app khác đang giữ.
fn bind_keys(app: &AppHandle, c: &Cfg) -> Vec<String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let mut busy = vec![];
    for (name, combo) in &c.keys {
        let act = name.clone();
        let ok = Shortcut::from_str(combo).is_ok_and(|s| {
            gs.on_shortcut(s, move |app, _, e| {
                if e.state == ShortcutState::Pressed {
                    run_key(app, &act)
                }
            })
            .is_ok()
        });
        if !ok {
            busy.push(name.clone());
        }
    }
    *app.state::<Busy>().0.lock().unwrap() = busy.clone();
    busy
}

/// Cài đặt đã ghi trên máy và các phím đang bị app khác giữ.
#[tauri::command]
fn prefs(app: AppHandle) -> (Cfg, Vec<String>) {
    (cfg(&app), app.state::<Busy>().0.lock().unwrap().clone())
}

#[tauri::command(async)]
fn show_popup(app: AppHandle, tab: String, min: Option<bool>) {
    minimize_full(&app, min);
    popup(&app, if tab.is_empty() { "open" } else { &tab });
}

#[tauri::command]
fn apply(app: AppHandle, cfg: String) -> Result<Vec<String>, String> {
    let old = self::cfg(&app);
    let mut c: Cfg = serde_json::from_str(&cfg).map_err(|e| e.to_string())?;
    c.tucked = old.tucked;
    save(&app, c.clone());
    if let Some(w) = app.get_webview_window("popup") {
        if c.side != old.side {
            place(&w, &c, false);
        } else {
            let _ = w.set_always_on_top(c.top || c.tucked);
        }
    }
    if c.lang != old.lang {
        if let (Some(t), Ok(m)) = (app.tray_by_id("main"), tray_menu(&app, &c.lang)) {
            let _ = t.set_menu(Some(m));
        }
    }
    // Trang gửi lại toàn bộ cài đặt sau mỗi thay đổi nhỏ: chỉ đăng ký lại phím khi phím đổi hoặc còn phím chưa lấy được
    let busy = app.state::<Busy>().0.lock().unwrap().clone();
    Ok(if c.keys != old.keys || !busy.is_empty() { bind_keys(&app, &c) } else { busy })
}

#[tauri::command]
fn autostart(app: AppHandle, on: bool) -> Result<(), String> {
    let a = app.autolaunch();
    if on { a.enable() } else { a.disable() }.map_err(|e| e.to_string())
}

#[tauri::command]
fn notify(app: AppHandle, title: String, body: String) -> Result<(), String> {
    app.notification().builder().title(title).body(body).show().map_err(|e| e.to_string())
}

// Lệnh tạo hoặc đổi cửa sổ phải chạy ngoài luồng chính, nếu không WebView2 trên Windows bị treo
#[tauri::command(async)]
fn tuck(app: AppHandle, on: bool, min: Option<bool>) {
    set_tucked(&app, on);
    minimize_full(&app, min);
}

#[tauri::command(async)]
fn show_full(app: AppHandle, page: String) {
    full(&app, &page);
}

#[tauri::command]
async fn update(app: AppHandle) -> Result<Option<String>, String> {
    let found = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?;
    let Some(u) = found else { return Ok(None) };
    let version = u.version.clone();
    tauri::async_runtime::spawn(async move {
        match u.download_and_install(|_, _| {}, || {}).await {
            Ok(()) => app.restart(),
            Err(e) => {
                let _ = app.emit("update", e.to_string());
            }
        }
    });
    Ok(Some(version))
}

fn tray_menu(app: &AppHandle, l: &str) -> tauri::Result<Menu<tauri::Wry>> {
    let item = |id: &str, text: &str| MenuItem::with_id(app, id, text, true, None::<&str>);
    Menu::with_items(
        app,
        &[
            &item("full", say(l, "Mở MeishiDesk", "Open MeishiDesk", "MeishiDeskを開く"))?,
            &item("popup", say(l, "Hiện hoặc ẩn Popup", "Show or hide popup", "ポップアップの表示・非表示"))?,
            &item("chat", say(l, "Chat và file", "Chat and files", "チャットとファイル"))?,
            &item("note", say(l, "Ghi nhanh", "Quick note", "クイックメモ"))?,
            &PredefinedMenuItem::separator(app)?,
            &item("quit", say(l, "Thoát", "Quit", "終了"))?,
        ],
    )
}

fn setup(app: &AppHandle) -> tauri::Result<()> {
    let stored = cfg_file(app).and_then(|f| fs::read(f).ok()).and_then(|b| serde_json::from_slice::<Cfg>(&b).ok());
    let first = stored.is_none();
    // Mỗi lần khởi động đều bắt đầu ở Popup thu gọn
    let c = Cfg { tucked: true, ..stored.unwrap_or_default() };
    app.manage(Shared(Mutex::new(c.clone())));
    app.manage(Busy(Mutex::new(vec![])));
    if first {
        save(app, c.clone());
        let _ = app.autolaunch().enable();
    }
    let w = window(app, "popup", format!("{PAGE}?popup&tuck"))?;
    place(&w, &c, false);
    let _ = w.show();
    // Lúc vừa bật máy, vị trí đặt trước khi cửa sổ hiện có thể bị Windows bỏ qua: đặt lại sau khi đã hiện
    let app2 = app.clone();
    std::thread::spawn(move || {
        for wait in [300, 1500] {
            std::thread::sleep(Duration::from_millis(wait));
            let c = cfg(&app2);
            if c.tucked {
                place(&w, &c, false);
            }
        }
    });
    let icon = app.default_window_icon().cloned().expect("icon");
    TrayIconBuilder::with_id("main")
        .icon(icon)
        .tooltip("MeishiDesk")
        .menu(&tray_menu(app, &c.lang)?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| match e.id.as_ref() {
            "quit" => app.exit(0),
            id => run_key(app, id),
        })
        .on_tray_icon_event(|t, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                toggle_popup(t.app_handle(), false);
            }
        })
        .build(app)?;
    bind_keys(app, &c);
    if !std::env::args().any(|a| a == "--hidden") {
        full(app, "");
    }
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| full(app, "")))
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--hidden"])))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![apply, autostart, notify, tuck, show_full, show_popup, prefs, update])
        .on_window_event(|w, e| {
            if w.label() != "popup" {
                return;
            }
            match e {
                // Alt+F4 trên Popup chỉ ẩn, app vẫn chạy ở khay
                WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    let _ = w.hide();
                }
                WindowEvent::Focused(false) => {
                    let (app, c) = (w.app_handle(), cfg(w.app_handle()));
                    if c.autotuck && !c.tucked && w.is_visible().unwrap_or(false) {
                        run_key(app, "tuck");
                    }
                }
                _ => {}
            }
        })
        .setup(|app| Ok(setup(app.handle())?))
        .build(tauri::generate_context!())
        .expect("MeishiDesk")
        .run(|_, e| {
            // Đóng cửa sổ lớn thì app vẫn chạy nền; chỉ "Thoát" ở khay mới dừng hẳn
            if let RunEvent::ExitRequested { api, code: None, .. } = e {
                api.prevent_exit();
            }
        });
}
