#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{WebviewUrl, WebviewWindowBuilder};

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let win = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("移山计划 · 地月方舟")
                .inner_size(1600.0, 900.0)
                .min_inner_size(1280.0, 720.0)
                .theme(Some(tauri::Theme::Dark))
                .decorations(true)
                // 关掉浏览器后台节流与显卡黑名单：桌面版最大的性能收益来自这里
                .additional_browser_args(
                    "--disable-background-timer-throttling \
                     --disable-backgrounding-occluded-windows \
                     --disable-renderer-backgrounding \
                     --ignore-gpu-blocklist \
                     --enable-gpu-rasterization \
                     --enable-zero-copy",
                )
                .build()?;
            let _ = win.set_focus();
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
