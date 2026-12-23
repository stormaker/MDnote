use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Debug, Serialize, Clone)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub extension: Option<String>,
    pub children: Option<Vec<FileEntry>>,
}

#[derive(Debug, Serialize)]
pub struct SearchMatch {
    pub path: String,
    pub file_name: String,
    pub line: usize,
    pub snippet: String,
}

#[derive(Debug, Serialize)]
pub struct FileInfo {
    pub path: String,
    pub name: String,
    pub size_bytes: u64,
    pub content: String,
}

#[derive(Debug, Serialize)]
pub struct SavedImageInfo {
    pub abs_path: String,
    pub rel_path: String,
    pub file_name: String,
}

#[tauri::command]
pub fn fs_save_image_to_assets(
    base_dir: String,
    file_name: String,
    bytes: Vec<u8>,
) -> Result<SavedImageInfo, String> {
    let assets_dir = Path::new(&base_dir).join("assets");
    if !assets_dir.exists() {
        fs::create_dir_all(&assets_dir)
            .map_err(|e| format!("创建 assets 目录失败: {}", e))?;
    }

    let safe_name = Path::new(&file_name)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("image.png")
        .replace(' ', "-");

    let mut target = assets_dir.join(&safe_name);
    let mut final_name = safe_name.clone();
    if target.exists() {
        let stem = Path::new(&safe_name)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("image");
        let ext = Path::new(&safe_name)
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("png");
        let mut idx = 1usize;
        loop {
            final_name = format!("{}-{}.{}", stem, idx, ext);
            target = assets_dir.join(&final_name);
            if !target.exists() {
                break;
            }
            idx += 1;
        }
    }

    fs::write(&target, &bytes).map_err(|e| format!("保存图片失败: {}", e))?;
    Ok(SavedImageInfo {
        abs_path: target.to_string_lossy().to_string(),
        rel_path: format!("assets/{}", final_name),
        file_name: final_name,
    })
}

const MARKDOWN_EXTS: &[&str] = &[
    "md", "markdown", "mmd", "mdown", "mkd", "mdwn", "mdtxt", "mdtext", "rmd", "rmarkdown", "qmd",
    "mdx", "txt", "text",
];

fn is_hidden_or_ignored(name: &str) -> bool {
    name.starts_with('.')
        || matches!(
            name,
            "node_modules" | "target" | "dist" | "build" | "__pycache__"
        )
}

fn is_supported_file(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|ext| MARKDOWN_EXTS.contains(&ext.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

fn read_dir_tree(dir: &Path, depth: usize, max_depth: usize) -> Vec<FileEntry> {
    if depth > max_depth {
        return Vec::new();
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };

    let mut dirs = Vec::new();
    let mut files = Vec::new();

    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        if is_hidden_or_ignored(&name) {
            continue;
        }
        if path.is_dir() {
            let children = read_dir_tree(&path, depth + 1, max_depth);
            if !children.is_empty() || depth < 2 {
                dirs.push(FileEntry {
                    name,
                    path: path.to_string_lossy().to_string(),
                    is_dir: true,
                    extension: None,
                    children: Some(children),
                });
            }
        } else if is_supported_file(&path) {
            let ext = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|s| s.to_string());
            files.push(FileEntry {
                name,
                path: path.to_string_lossy().to_string(),
                is_dir: false,
                extension: ext,
                children: None,
            });
        }
    }

    dirs.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    files.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    dirs.extend(files);
    dirs
}

#[tauri::command]
pub fn fs_read_file(path: String) -> Result<FileInfo, String> {
    let pb = PathBuf::from(&path);
    if !pb.exists() {
        return Err(format!("文件不存在: {}", path));
    }
    let meta = fs::metadata(&pb).map_err(|e| format!("读取文件信息失败: {}", e))?;
    let bytes = fs::read(&pb).map_err(|e| format!("读取文件失败: {}", e))?;
    let content = String::from_utf8(bytes)
        .unwrap_or_else(|e| String::from_utf8_lossy(e.as_bytes()).into_owned());
    let name = pb
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.clone());

    Ok(FileInfo {
        path,
        name,
        size_bytes: meta.len(),
        content,
    })
}

#[tauri::command]
pub fn fs_write_file(path: String, content: String) -> Result<(), String> {
    let pb = PathBuf::from(&path);
    if let Some(parent) = pb.parent() {
        if !parent.exists() {
            fs::create_dir_all(parent).map_err(|e| format!("创建目录失败: {}", e))?;
        }
    }
    fs::write(&pb, content.as_bytes()).map_err(|e| format!("保存文件失败: {}", e))
}

#[tauri::command]
pub fn fs_create_file(dir: String, name: String) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("文件名不能为空".to_string());
    }
    let final_name = if trimmed.contains('.') {
        trimmed.to_string()
    } else {
        format!("{}.md", trimmed)
    };
    let full = Path::new(&dir).join(final_name);
    if full.exists() {
        return Err(format!("文件已存在: {}", full.display()));
    }
    let title = full
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "Untitled".to_string());
    fs::write(&full, format!("# {}\n\n", title)).map_err(|e| format!("创建文件失败: {}", e))?;
    Ok(full.to_string_lossy().to_string())
}

#[tauri::command]
pub fn fs_rename_entry(old_path: String, new_name: String) -> Result<String, String> {
    let old = PathBuf::from(&old_path);
    let parent = old
        .parent()
        .ok_or_else(|| "无法确定父目录".to_string())?;
    let trimmed = new_name.trim();
    if trimmed.is_empty() {
        return Err("名称不能为空".to_string());
    }
    let target = parent.join(trimmed);
    if target.exists() {
        return Err(format!("目标已存在: {}", target.display()));
    }
    fs::rename(&old, &target).map_err(|e| format!("重命名失败: {}", e))?;
    Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
pub fn fs_delete_entry(path: String) -> Result<(), String> {
    let pb = PathBuf::from(&path);
    if !pb.exists() {
        return Err(format!("路径不存在: {}", path));
    }
    if pb.is_dir() {
        fs::remove_dir_all(&pb).map_err(|e| format!("删除目录失败: {}", e))
    } else {
        fs::remove_file(&pb).map_err(|e| format!("删除文件失败: {}", e))
    }
}

#[tauri::command]
pub fn fs_list_dir(path: String) -> Result<Vec<FileEntry>, String> {
    let pb = PathBuf::from(&path);
    if !pb.is_dir() {
        return Err(format!("不是有效目录: {}", path));
    }
    Ok(read_dir_tree(&pb, 0, 6))
}

fn search_recursive(
    dir: &Path,
    query_lower: &str,
    results: &mut Vec<SearchMatch>,
    max_results: usize,
) {
    if results.len() >= max_results {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        if results.len() >= max_results {
            return;
        }
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        if is_hidden_or_ignored(&name) {
            continue;
        }
        if path.is_dir() {
            search_recursive(&path, query_lower, results, max_results);
        } else if is_supported_file(&path) {
            if let Ok(text) = fs::read_to_string(&path) {
                for (idx, line) in text.lines().enumerate() {
                    if line.to_lowercase().contains(query_lower) {
                        let snippet: String = line.trim().chars().take(120).collect();
                        results.push(SearchMatch {
                            path: path.to_string_lossy().to_string(),
                            file_name: name.clone(),
                            line: idx + 1,
                            snippet,
                        });
                        if results.len() >= max_results {
                            return;
                        }
                    }
                }
            }
        }
    }
}

#[tauri::command]
pub fn fs_search_in_folder(folder: String, query: String) -> Result<Vec<SearchMatch>, String> {
    let q = query.trim();
    if q.is_empty() {
        return Ok(Vec::new());
    }
    let pb = PathBuf::from(&folder);
    if !pb.is_dir() {
        return Err(format!("目录不存在: {}", folder));
    }
    let mut results = Vec::new();
    search_recursive(&pb, &q.to_lowercase(), &mut results, 100);
    Ok(results)
}

#[tauri::command]
pub fn reveal_in_finder(path: String) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .args(["-R", &path])
            .spawn()
            .map_err(|e| format!("打开 Finder 失败: {}", e))?;
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .args(["/select,", &path])
            .spawn()
            .map_err(|e| format!("打开资源管理器失败: {}", e))?;
    }
    #[cfg(target_os = "linux")]
    {
        let parent = Path::new(&path)
            .parent()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or(path);
        Command::new("xdg-open")
            .arg(&parent)
            .spawn()
            .map_err(|e| format!("打开文件管理器失败: {}", e))?;
    }
    Ok(())
}
