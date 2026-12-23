use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Debug, Serialize, Clone)]
pub struct CustomThemeInfo {
    pub id: String,
    pub name: String,
    pub css_path: String,
    pub js_path: Option<String>,
    pub css_content: String,
    pub js_content: Option<String>,
}

pub fn themes_dir() -> Result<PathBuf, String> {
    let base = dirs::config_dir()
        .or_else(dirs::home_dir)
        .ok_or_else(|| "无法定位用户配置目录".to_string())?;
    let dir = base.join("mdnote").join("themes");
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("创建主题目录失败: {}", e))?;
    }
    Ok(dir)
}

#[tauri::command]
pub fn themes_get_dir() -> Result<String, String> {
    Ok(themes_dir()?.to_string_lossy().to_string())
}

#[tauri::command]
pub fn themes_list() -> Result<Vec<CustomThemeInfo>, String> {
    let dir = themes_dir()?;
    let Ok(entries) = fs::read_dir(&dir) else {
        return Ok(Vec::new());
    };

    let mut themes = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|s| s.to_ascii_lowercase());
        if ext.as_deref() != Some("css") {
            continue;
        }
        let Some(stem) = path.file_stem().and_then(|s| s.to_str()) else {
            continue;
        };
        let css_content = match fs::read_to_string(&path) {
            Ok(s) => s,
            Err(_) => continue,
        };
        // Optional companion JS script (same basename .js) for CSS+JS templates
        let js_candidate = path.with_extension("js");
        let (js_path, js_content) = if js_candidate.is_file() {
            match fs::read_to_string(&js_candidate) {
                Ok(js) => (Some(js_candidate.to_string_lossy().to_string()), Some(js)),
                Err(_) => (None, None),
            }
        } else {
            (None, None)
        };

        themes.push(CustomThemeInfo {
            id: format!("custom:{}", stem),
            name: stem.to_string(),
            css_path: path.to_string_lossy().to_string(),
            js_path,
            css_content,
            js_content,
        });
    }

    themes.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(themes)
}

#[tauri::command]
pub fn themes_import_css(source_path: String) -> Result<CustomThemeInfo, String> {
    let src = Path::new(&source_path);
    if !src.is_file() {
        return Err(format!("主题文件不存在: {}", source_path));
    }
    let file_name = src
        .file_name()
        .ok_or_else(|| "无效的主题文件名".to_string())?;
    let dest_dir = themes_dir()?;
    let dest_css = dest_dir.join(file_name);
    fs::copy(src, &dest_css).map_err(|e| format!("复制 CSS 主题失败: {}", e))?;

    // If a sibling .js template script exists next to the imported .css, copy it too
    let src_js = src.with_extension("js");
    let (js_path, js_content) = if src_js.is_file() {
        let dest_js = dest_css.with_extension("js");
        let _ = fs::copy(&src_js, &dest_js);
        match fs::read_to_string(&dest_js) {
            Ok(js) => (Some(dest_js.to_string_lossy().to_string()), Some(js)),
            Err(_) => (None, None),
        }
    } else {
        (None, None)
    };

    let stem = dest_css
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("custom")
        .to_string();
    let css_content =
        fs::read_to_string(&dest_css).map_err(|e| format!("读取主题失败: {}", e))?;

    Ok(CustomThemeInfo {
        id: format!("custom:{}", stem),
        name: stem,
        css_path: dest_css.to_string_lossy().to_string(),
        js_path,
        css_content,
        js_content,
    })
}

#[tauri::command]
pub fn themes_open_dir() -> Result<(), String> {
    let dir = themes_dir()?;
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("打开主题目录失败: {}", e))?;
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("打开主题目录失败: {}", e))?;
    }
    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("打开主题目录失败: {}", e))?;
    }
    Ok(())
}
