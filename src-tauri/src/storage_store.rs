//! 桌面存档文件仓库（纯 std，不依赖 Tauri 类型，便于独立 rustc --test 验证）。
//!
//! 安全与可靠性设计：
//! - 键名按 UTF-8 字节做 hex 编码作为文件名，天然免疫路径穿越（`..` / `/` / `\\` 全部变成十六进制字符），
//!   且双射不碰撞；键长限制 1..=120 字节，保证文件名 ≤ 240 字符 < Windows MAX_PATH 单段上限 255。
//! - 值上限 10 MiB，防止异常输入把磁盘写满。
//! - 写入采用「同目录临时文件 + rename 原子替换」，崩溃/断电不会留下半个 JSON 把存档写坏。

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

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
    fs::write(&tmp, value.as_bytes())?;
    match fs::rename(&tmp, &dest) {
        Ok(()) => Ok(()),
        Err(first_err) => {
            // 兜底：个别平台/杀软占用目标句柄时先删再改名；临时文件清理失败不影响返回原始错误。
            if dest.exists() {
                fs::remove_file(&dest)?;
                match fs::rename(&tmp, &dest) {
                    Ok(()) => Ok(()),
                    Err(e) => {
                        let _ = fs::remove_file(&tmp);
                        Err(e)
                    }
                }
            } else {
                let _ = fs::remove_file(&tmp);
                Err(first_err)
            }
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
}
