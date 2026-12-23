use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use std::path::Path;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};

pub struct WatcherState {
    watcher: Mutex<Option<RecommendedWatcher>>,
    last_local_write: Mutex<Option<Instant>>,
}

impl Default for WatcherState {
    fn default() -> Self {
        Self {
            watcher: Mutex::new(None),
            last_local_write: Mutex::new(None),
        }
    }
}

#[tauri::command]
pub fn watch_note_local_write(state: State<'_, WatcherState>) {
    if let Ok(mut guard) = state.last_local_write.lock() {
        *guard = Some(Instant::now());
    }
}

#[tauri::command]
pub fn watch_file(
    app: AppHandle,
    state: State<'_, WatcherState>,
    path: String,
) -> Result<(), String> {
    let target = Path::new(&path).to_path_buf();
    if !target.exists() {
        return Ok(());
    }

    let watch_path_str = path.clone();
    let app_handle = app.clone();
    let mut watcher = notify::recommended_watcher(move |res: Result<Event, notify::Error>| {
        if let Ok(event) = res {
            if matches!(
                event.kind,
                EventKind::Modify(_) | EventKind::Create(_)
            ) {
                let _ = app_handle.emit("file-changed", &watch_path_str);
            }
        }
    })
    .map_err(|e| format!("初始化文件监听失败: {}", e))?;

    watcher
        .watch(&target, RecursiveMode::NonRecursive)
        .map_err(|e| format!("监听文件失败: {}", e))?;

    if let Ok(mut guard) = state.watcher.lock() {
        *guard = Some(watcher);
    }
    Ok(())
}

#[tauri::command]
pub fn unwatch_file(state: State<'_, WatcherState>) {
    if let Ok(mut guard) = state.watcher.lock() {
        *guard = None;
    }
}

#[allow(dead_code)]
pub fn is_recent_local_write(state: &WatcherState) -> bool {
    if let Ok(guard) = state.last_local_write.lock() {
        if let Some(ts) = *guard {
            return ts.elapsed() < Duration::from_millis(1200);
        }
    }
    false
}
