use std::fs;
use std::path::PathBuf;

pub fn settings_file_path() -> Result<PathBuf, String> {
    let base = dirs::config_dir()
        .or_else(dirs::home_dir)
        .ok_or_else(|| "无法定位应用配置目录".to_string())?;
    let dir = base.join("mdnote");
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("创建配置目录失败: {}", e))?;
    }
    Ok(dir.join("settings.json"))
}

#[tauri::command]
pub fn settings_get_path() -> Result<String, String> {
    Ok(settings_file_path()?.to_string_lossy().to_string())
}

#[tauri::command]
pub fn settings_load() -> Result<String, String> {
    let path = settings_file_path()?;
    if !path.exists() {
        return Ok("{}".to_string());
    }
    fs::read_to_string(&path).map_err(|e| format!("读取 settings.json 失败: {}", e))
}

#[tauri::command]
pub fn settings_save(json_content: String) -> Result<String, String> {
    let path = settings_file_path()?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, json_content.as_bytes())
        .map_err(|e| format!("写入 settings.json 失败: {}", e))?;
    fs::rename(&tmp, &path).map_err(|e| format!("更新 settings.json 失败: {}", e))?;
    Ok(path.to_string_lossy().to_string())
}
