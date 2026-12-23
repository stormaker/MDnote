mod commands;

use commands::export_commands::{
    check_pandoc_status, check_pdf_engine_status, export_docx_pandoc, export_html, export_pdf,
};
use commands::fs_commands::{
    fs_create_file, fs_delete_entry, fs_list_dir, fs_read_file, fs_rename_entry,
    fs_save_image_to_assets, fs_search_in_folder, fs_write_file, reveal_in_finder,
};
use commands::theme_commands::{
    themes_get_dir, themes_import_css, themes_list, themes_open_dir,
};
use commands::settings_commands::{settings_get_path, settings_load, settings_save};
use commands::watcher_commands::{unwatch_file, watch_file, watch_note_local_write, WatcherState};
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{Emitter, Manager};

struct PendingOpenFile(Mutex<Option<String>>);

#[tauri::command]
fn get_pending_open_file(state: tauri::State<'_, PendingOpenFile>) -> Option<String> {
    state.0.lock().ok().and_then(|mut g| g.take())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(WatcherState::default())
        .manage(PendingOpenFile(Mutex::new(None)))
        .setup(|app| {
            let new_item = MenuItem::with_id(app, "menu-new", "新建文档", true, Some("CmdOrCtrl+N"))?;
            let open_item =
                MenuItem::with_id(app, "menu-open", "打开文件…", true, Some("CmdOrCtrl+O"))?;
            let open_folder_item = MenuItem::with_id(
                app,
                "menu-open-folder",
                "打开文件夹…",
                true,
                Some("CmdOrCtrl+Shift+O"),
            )?;
            let save_item = MenuItem::with_id(app, "menu-save", "保存", true, Some("CmdOrCtrl+S"))?;
            let save_as_item = MenuItem::with_id(
                app,
                "menu-save-as",
                "另存为…",
                true,
                Some("CmdOrCtrl+Shift+S"),
            )?;

            let export_html_item =
                MenuItem::with_id(app, "menu-export-html", "HTML…", true, None::<&str>)?;
            let export_pdf_item =
                MenuItem::with_id(app, "menu-export-pdf", "PDF…", true, None::<&str>)?;
            let export_docx_item = MenuItem::with_id(
                app,
                "menu-export-docx",
                "Word (.docx) — Pandoc…",
                true,
                None::<&str>,
            )?;
            let export_modal_item =
                MenuItem::with_id(app, "menu-export-modal", "导出设置…", true, Some("CmdOrCtrl+E"))?;

            let export_submenu = Submenu::with_items(
                app,
                "导出",
                true,
                &[
                    &export_html_item,
                    &export_pdf_item,
                    &export_docx_item,
                    &PredefinedMenuItem::separator(app)?,
                    &export_modal_item,
                ],
            )?;

            // Build "最近打开" submenu from persisted settings.json
            let mut recent_items: Vec<Box<dyn tauri::menu::IsMenuItem<tauri::Wry>>> = Vec::new();
            let recent_paths: Vec<String> = commands::settings_commands::settings_load()
                .ok()
                .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok())
                .and_then(|v| v.get("recentFiles").cloned())
                .and_then(|arr| arr.as_array().cloned())
                .map(|arr| {
                    arr.into_iter()
                        .filter_map(|x| x.as_str().map(|s| s.to_string()))
                        .take(10)
                        .collect()
                })
                .unwrap_or_default();
            if recent_paths.is_empty() {
                recent_items.push(Box::new(MenuItem::with_id(
                    app,
                    "menu-recent-empty",
                    "（无最近文件）",
                    false,
                    None::<&str>,
                )?));
            } else {
                for p in recent_paths {
                    let label = std::path::Path::new(&p)
                        .file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or(&p)
                        .to_string();
                    recent_items.push(Box::new(MenuItem::with_id(
                        app,
                        format!("menu-recent:{}", p),
                        label,
                        true,
                        None::<&str>,
                    )?));
                }
                recent_items.push(Box::new(PredefinedMenuItem::separator(app)?));
                recent_items.push(Box::new(MenuItem::with_id(
                    app,
                    "menu-recent-clear",
                    "清除菜单",
                    true,
                    None::<&str>,
                )?));
            }
            let recent_refs: Vec<&dyn tauri::menu::IsMenuItem<tauri::Wry>> =
                recent_items.iter().map(|b| b.as_ref()).collect();
            let recent_submenu = Submenu::with_items(app, "最近打开", true, &recent_refs)?;

            let file_menu = Submenu::with_items(
                app,
                "文件",
                true,
                &[
                    &new_item,
                    &open_item,
                    &open_folder_item,
                    &recent_submenu,
                    &PredefinedMenuItem::separator(app)?,
                    &save_item,
                    &save_as_item,
                    &PredefinedMenuItem::separator(app)?,
                    &export_submenu,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::close_window(app, Some("关闭窗口"))?,
                ],
            )?;

            let edit_menu = Submenu::with_items(
                app,
                "编辑",
                true,
                &[
                    &PredefinedMenuItem::undo(app, Some("撤销"))?,
                    &PredefinedMenuItem::redo(app, Some("重做"))?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::cut(app, Some("剪切"))?,
                    &PredefinedMenuItem::copy(app, Some("复制"))?,
                    &PredefinedMenuItem::paste(app, Some("粘贴"))?,
                    &PredefinedMenuItem::select_all(app, Some("全选"))?,
                ],
            )?;

            let toggle_sidebar_item = MenuItem::with_id(
                app,
                "menu-toggle-sidebar",
                "显示 / 隐藏侧边栏",
                true,
                Some("CmdOrCtrl+Shift+L"),
            )?;
            let sidebar_outline_item = MenuItem::with_id(
                app,
                "menu-sidebar-outline",
                "大纲",
                true,
                Some("Ctrl+CmdOrCtrl+1"),
            )?;
            let sidebar_files_item = MenuItem::with_id(
                app,
                "menu-sidebar-files",
                "文件树",
                true,
                Some("Ctrl+CmdOrCtrl+3"),
            )?;
            let sidebar_search_item = MenuItem::with_id(
                app,
                "menu-sidebar-search",
                "搜索",
                true,
                Some("CmdOrCtrl+Shift+F"),
            )?;
            let mode_wysiwyg_item =
                MenuItem::with_id(app, "menu-mode-wysiwyg", "所见即所得模式", true, None::<&str>)?;
            let mode_source_item =
                MenuItem::with_id(app, "menu-mode-source", "源代码模式", true, Some("CmdOrCtrl+/"))?;
            let mode_read_item =
                MenuItem::with_id(app, "menu-mode-read", "只读阅读模式", true, None::<&str>)?;
            let zoom_in_item =
                MenuItem::with_id(app, "menu-zoom-in", "放大字体", true, Some("CmdOrCtrl+="))?;
            let zoom_out_item =
                MenuItem::with_id(app, "menu-zoom-out", "缩小字体", true, Some("CmdOrCtrl+-"))?;
            let zoom_reset_item =
                MenuItem::with_id(app, "menu-zoom-reset", "实际大小", true, Some("CmdOrCtrl+Shift+0"))?;
            let focus_item = MenuItem::with_id(
                app,
                "menu-toggle-focus",
                "专注模式",
                true,
                Some("F8"),
            )?;

            let view_menu = Submenu::with_items(
                app,
                "视图",
                true,
                &[
                    &toggle_sidebar_item,
                    &sidebar_outline_item,
                    &sidebar_files_item,
                    &sidebar_search_item,
                    &PredefinedMenuItem::separator(app)?,
                    &mode_wysiwyg_item,
                    &mode_source_item,
                    &mode_read_item,
                    &PredefinedMenuItem::separator(app)?,
                    &zoom_in_item,
                    &zoom_out_item,
                    &zoom_reset_item,
                    &PredefinedMenuItem::separator(app)?,
                    &focus_item,
                    &PredefinedMenuItem::fullscreen(app, Some("进入全屏"))?,
                ],
            )?;

            let theme_github =
                MenuItem::with_id(app, "menu-theme:github", "Github", true, None::<&str>)?;
            let theme_newsprint =
                MenuItem::with_id(app, "menu-theme:newsprint", "Newsprint", true, None::<&str>)?;
            let theme_night =
                MenuItem::with_id(app, "menu-theme:night", "Night", true, None::<&str>)?;
            let import_theme_item =
                MenuItem::with_id(app, "menu-import-theme", "导入主题…", true, None::<&str>)?;
            let open_themes_dir_item =
                MenuItem::with_id(app, "menu-open-themes-dir", "打开主题文件夹…", true, None::<&str>)?;

            let mut theme_items: Vec<Box<dyn tauri::menu::IsMenuItem<tauri::Wry>>> = vec![
                Box::new(theme_github),
                Box::new(theme_newsprint),
                Box::new(theme_night),
            ];
            if let Ok(custom_list) = commands::theme_commands::themes_list() {
                for t in custom_list {
                    let lower = t.name.to_lowercase();
                    // Deduplicate built-in theme names so everything lives in one clean list
                    if matches!(lower.as_str(), "github" | "newsprint" | "night") {
                        continue;
                    }
                    let item_id = format!("menu-theme:{}", t.id);
                    let mut chars = t.name.chars();
                    let display = match chars.next() {
                        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                        None => t.name.clone(),
                    };
                    let label = if t.js_content.is_some() {
                        format!("{} (+JS)", display)
                    } else {
                        display
                    };
                    theme_items.push(Box::new(MenuItem::with_id(
                        app,
                        item_id,
                        label,
                        true,
                        None::<&str>,
                    )?));
                }
            }
            theme_items.push(Box::new(PredefinedMenuItem::separator(app)?));
            theme_items.push(Box::new(import_theme_item));
            theme_items.push(Box::new(open_themes_dir_item));
            let theme_refs: Vec<&dyn tauri::menu::IsMenuItem<tauri::Wry>> =
                theme_items.iter().map(|b| b.as_ref()).collect();
            let theme_menu = Submenu::with_items(app, "主题", true, &theme_refs)?;

            let prefs_item =
                MenuItem::with_id(app, "menu-preferences", "设置…", true, Some("CmdOrCtrl+,"))?;

            let app_menu = Submenu::with_items(
                app,
                "MDnote",
                true,
                &[
                    &PredefinedMenuItem::about(app, Some("关于 MDnote"), None)?,
                    &PredefinedMenuItem::separator(app)?,
                    &prefs_item,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::hide(app, Some("隐藏 MDnote"))?,
                    &PredefinedMenuItem::quit(app, Some("退出 MDnote"))?,
                ],
            )?;

            let menu = Menu::with_items(app, &[&app_menu, &file_menu, &edit_menu, &view_menu, &theme_menu])?;
            app.set_menu(menu)?;

            app.on_menu_event(|app_handle, event| {
                let id = event.id().as_ref();
                let _ = app_handle.emit("menu-action", id);
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            fs_read_file,
            fs_write_file,
            fs_create_file,
            fs_rename_entry,
            fs_delete_entry,
            fs_list_dir,
            fs_search_in_folder,
            fs_save_image_to_assets,
            reveal_in_finder,
            export_html,
            export_pdf,
            export_docx_pandoc,
            check_pandoc_status,
            check_pdf_engine_status,
            watch_file,
            unwatch_file,
            watch_note_local_write,
            themes_get_dir,
            themes_list,
            themes_import_css,
            themes_open_dir,
            settings_get_path,
            settings_load,
            settings_save,
            get_pending_open_file,
        ])
        .build(tauri::generate_context!())
        .expect("error while building MDnote");

    app.run(|app_handle, event| {
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Opened { urls } = event {
            if let Some(url) = urls.first() {
                if let Ok(path) = url.to_file_path() {
                    let path_str = path.to_string_lossy().to_string();
                    if let Some(pending) = app_handle.try_state::<PendingOpenFile>() {
                        if let Ok(mut g) = pending.0.lock() {
                            *g = Some(path_str.clone());
                        }
                    }
                    let _ = app_handle.emit("open-file-path", &path_str);
                }
            }
        }
    });
}
