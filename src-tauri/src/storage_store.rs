//! 桌面存档文件仓库（纯 std，不依赖 Tauri 类型，便于独立 rustc --test 验证）。
//!
//! 安全与可靠性设计：
//! - 键名按 UTF-8 字节做 hex 编码作为文件名，天然免疫路径穿越（`..` / `/` / `\\` 全部变成十六进制字符），
//!   且双射不碰撞；键长限制 1..=120 字节，保证文件名 ≤ 240 字符 < Windows MAX_PATH 单段上限 255。
//! - 值上限 10 MiB，防止异常输入把磁盘写满。
//! - 写入采用「同目录临时文件 + rename 原子替换」，崩溃/断电不会留下半个 JSON 把存档写坏。

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::thread;
use std::time::Duration;

const MAX_KEY_BYTES: usize = 120;
const MAX_VALUE_BYTES: usize = 10 * 1024 * 1024;

static TMP_COUNTER: AtomicU64 = AtomicU64::new(1);

fn key_to_hex(key: &str) -> io::Result<String> {
    let bytes = key.as_bytes();
    if bytes.is_empty() || bytes.len() > MAX_KEY_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "storage key length must be 1..=120 bytes",
        ));
    }
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        out.push_str(&format!("{b:02x}"));
    }
    Ok(out)
}

fn item_path(root: &Path, key: &str) -> io::Result<PathBuf> {
    Ok(root.join(format!("{}.txt", key_to_hex(key)?)))
}

/// 写临时文件并 sync_all 强制落盘：防止断电时目录项先持久化而数据块未刷盘产生 0 字节损坏档。
fn write_tmp_synced(tmp: &Path, bytes: &[u8]) -> io::Result<()> {
    let res = (|| {
        let mut f = fs::OpenOptions::new().write(true).create_new(true).open(tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
        Ok(())
    })();
    if res.is_err() {
        let _ = fs::remove_file(tmp);
    }
    res
}

pub fn save_item(root: &Path, key: &str, value: &str) -> io::Result<()> {
    if value.len() > MAX_VALUE_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "storage value exceeds 10 MiB limit",
        ));
    }
    fs::create_dir_all(root)?;
    let hex = key_to_hex(key)?;
    let dest = root.join(format!("{hex}.txt"));
    let seq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let tmp = root.join(format!(".{hex}.{}.{}.tmp", std::process::id(), seq));
    write_tmp_synced(&tmp, value.as_bytes())?;

    match fs::rename(&tmp, &dest) {
        Ok(()) => Ok(()),
        Err(first_err) => {
            // 阶段 CU 数据安全铁律：绝不再执行「先 remove_file(dest) 再 rename」！
            // 杀软/索引器瞬时锁句柄时，先删旧档会导致第二次 rename 失败后玩家唯一存档永久丢失。
            // 策略：先把原档字节读入内存兜底 → 退避重试原子 rename（Windows 同卷原子替换）→
            // 全部失败则清理本次临时文件、确保原档字节完好（若意外丢失则用内存备份恢复）并返回错误。
            let orig_bytes = if dest.exists() { fs::read(&dest).ok() } else { None };
            if dest.exists() {
                for attempt in 1..=5u64 {
                    thread::sleep(Duration::from_millis(20 * attempt));
                    if fs::rename(&tmp, &dest).is_ok() {
                        return Ok(());
                    }
                }
            }
            // 所有重试均失败：清理临时文件，确认原档内容完好
            let _ = fs::remove_file(&tmp);
            if let Some(bytes) = &orig_bytes {
                let intact = fs::read(&dest).map(|cur| &cur == bytes).unwrap_or(false);
                if !intact {
                    let _ = fs::write(&dest, bytes);
                }
            }
            Err(first_err)
        }
    }
}

pub fn load_item(root: &Path, key: &str) -> io::Result<Option<String>> {
    let path = item_path(root, key)?;
    match fs::read_to_string(path) {
        Ok(s) => Ok(Some(s)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

pub fn remove_item(root: &Path, key: &str) -> io::Result<()> {
    let path = item_path(root, key)?;
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_root(tag: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!("eg-storage-{tag}-{}-{nanos}", std::process::id()))
    }

    #[test]
    fn roundtrip_and_overwrite_and_remove() {
        let root = temp_root("roundtrip");
        assert_eq!(load_item(&root, "earthgame-save-v2").unwrap(), None);

        save_item(&root, "earthgame-save-v2", "{\"v\":3,\"中文\":\"月面\"}").unwrap();
        assert_eq!(
            load_item(&root, "earthgame-save-v2").unwrap().as_deref(),
            Some("{\"v\":3,\"中文\":\"月面\"}")
        );

        // 覆盖写必须替换而非拼接，且不残留临时文件
        save_item(&root, "earthgame-save-v2", "short").unwrap();
        assert_eq!(load_item(&root, "earthgame-save-v2").unwrap().as_deref(), Some("short"));
        let entries: Vec<_> = fs::read_dir(&root).unwrap().map(|e| e.unwrap().file_name()).collect();
        assert_eq!(entries.len(), 1, "expected only the final file, got {entries:?}");

        remove_item(&root, "earthgame-save-v2").unwrap();
        remove_item(&root, "earthgame-save-v2").unwrap(); // 幂等
        assert_eq!(load_item(&root, "earthgame-save-v2").unwrap(), None);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn keys_with_path_traversal_are_hex_encoded_and_isolated() {
        let root = temp_root("safe");
        let evil = "../../escape/key";
        save_item(&root, evil, "payload").unwrap();
        // 文件必须直接位于 root 下，root 父目录不得出现 escape 目录或文件
        assert!(!root.parent().unwrap().join("escape").exists());
        assert!(!root.join("../../escape/key.txt").exists());
        assert_eq!(load_item(&root, evil).unwrap().as_deref(), Some("payload"));
        // 不同键不串味
        assert_eq!(load_item(&root, "escape/key").unwrap(), None);
        remove_item(&root, evil).unwrap();
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn rejects_invalid_key_and_oversize_value() {
        let root = temp_root("limits");
        assert!(save_item(&root, "", "x").is_err());
        assert!(save_item(&root, &"a".repeat(121), "x").is_err());
        assert!(save_item(&root, "ok", &"x".repeat(MAX_VALUE_BYTES + 1)).is_err());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn failed_overwrite_never_deletes_or_corrupts_existing_save() {
        let root = temp_root("no-loss");
        let key = "earthgame-save-v2-slot2";
        save_item(&root, key, "chapter-3-day-88-valuable-save").unwrap();
        let dest = item_path(&root, key).unwrap();

        // Windows 下把已有存档设为只读可稳定触发 rename 覆盖失败（模拟外部占用/权限拒绝）；
        // 非 Windows 平台 root 运行可能忽略只读位，此时覆盖成功也属于合法原子替换，同样不得丢数据或残留 tmp。
        let mut perms = fs::metadata(&dest).unwrap().permissions();
        perms.set_readonly(true);
        fs::set_permissions(&dest, perms).unwrap();

        let res = save_item(&root, key, "short-overwrite-attempt");
        if res.is_err() {
            assert_eq!(
                load_item(&root, key).unwrap().as_deref(),
                Some("chapter-3-day-88-valuable-save"),
                "覆盖失败时玩家原存档必须一字节不少"
            );
        } else {
            assert_eq!(
                load_item(&root, key).unwrap().as_deref(),
                Some("short-overwrite-attempt")
            );
        }
        // 无论成败，目录里只能有最终的正式文件，绝不能留下 .tmp 半成品
        let names: Vec<_> = fs::read_dir(&root)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        assert_eq!(names.len(), 1, "不允许残留临时文件: {names:?}");

        // 恢复可写权限后必须能正常覆盖写，不被前次失败卡死
        let mut restore_perms = fs::metadata(&dest).unwrap().permissions();
        restore_perms.set_readonly(false);
        fs::set_permissions(&dest, restore_perms).unwrap();
        save_item(&root, key, "recovered-new-save").unwrap();
        assert_eq!(load_item(&root, key).unwrap().as_deref(), Some("recovered-new-save"));
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn multi_slot_keys_write_isolated_files_with_chinese_payload() {
        let root = temp_root("multislot");
        for slot in 0..4usize {
            let key = format!("earthgame-save-v2-slot{slot}");
            let payload = format!("{{\"slot\":{slot},\"day\":{},\"name\":\"月面基地-{slot}\"}}", 10 + slot);
            save_item(&root, &key, &payload).unwrap();
        }
        for slot in 0..4usize {
            let key = format!("earthgame-save-v2-slot{slot}");
            assert!(load_item(&root, &key).unwrap().unwrap().contains(&format!("月面基地-{slot}")));
        }
        assert_eq!(fs::read_dir(&root).unwrap().count(), 4);
        let _ = fs::remove_dir_all(&root);
    }
}
