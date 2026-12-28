fn main() {
    // Khai báo lệnh để chỉ đúng trang MeishiDesk (capabilities/web.json) được gọi
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&["apply", "autostart", "notify", "tuck", "show_full", "show_popup", "prefs", "update", "info"]),
    ))
    .expect("tauri build");
}
