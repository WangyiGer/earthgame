#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod storage_store;

use std::path::PathBuf;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

fn storage_root_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("saves");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

#[tauri::command]
fn load_storage_item(app: AppHandle, key: String) -> Result<Option<String>, String> {
    let root = storage_root_dir(&app)?;
    storage_store::load_item(&root, &key).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_storage_item(app: AppHandle, key: String, value: String) -> Result<(), String> {
    let root = storage_root_dir(&app)?;
    storage_store::save_item(&root, &key, &value).map_err(|e| e.to_string())
}

#[tauri::command]
fn remove_storage_item(app: AppHandle, key: String) -> Result<(), String> {
    let root = storage_root_dir(&app)?;
    storage_store::remove_item(&root, &key).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_storage_root(app: AppHandle) -> Result<String, String> {
    let dir = storage_root_dir(&app)?;
    Ok(dir.to_string_lossy().into_owned())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            load_storage_item,
            save_storage_item,
            remove_storage_item,
            get_storage_root
        ])
        .setup(|app| {
            let win = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("移山计划 · 地月方舟")
                .inner_size(1600.0, 900.0)
                .min_inner_size(1280.0, 720.0)
                .theme(Some(tauri::Theme::Dark))
                .decorations(true)
                // 保留显卡黑名单豁免与 GPU 光栅化/零拷贝参数；阶段 CT 移除
                // --disable-background-timer-throttling 等后台不节流参数：
                // 桌面版切后台（遮挡/最小化）后允许系统节流，配合前端 document.hidden
                // 停掉 R3F frameloop 与挂起 AudioContext，避免后台 GPU/CPU 空烧。
                .additional_browser_args(
                    "--ignore-gpu-blocklist \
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
