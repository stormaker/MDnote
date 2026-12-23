use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use uuid::Uuid;

#[derive(Debug, Serialize)]
pub struct ToolStatus {
    pub available: bool,
    pub path: Option<String>,
    pub version: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct HtmlExportOptions {
    pub output_path: String,
    pub html_document: String,
}

#[derive(Debug, Deserialize)]
pub struct PdfExportOptions {
    pub output_path: String,
    pub html_document: String,
    pub page_size: Option<String>,
    pub base_dir: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct DocxExportOptions {
    pub output_path: String,
    pub markdown: String,
    pub source_dir: Option<String>,
    pub toc: bool,
    pub number_sections: bool,
    pub reference_doc: Option<String>,
    pub pandoc_path: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ExportResult {
    pub output_path: String,
    pub size_bytes: u64,
    pub engine: String,
}

fn candidate_pandoc_paths() -> Vec<PathBuf> {
    let mut list = vec![
        PathBuf::from("/opt/homebrew/bin/pandoc"),
        PathBuf::from("/usr/local/bin/pandoc"),
        PathBuf::from("/usr/bin/pandoc"),
    ];
    if let Some(home) = dirs::home_dir() {
        list.push(home.join(".local/bin/pandoc"));
        list.push(home.join(".cabal/bin/pandoc"));
    }
    list.push(PathBuf::from("pandoc"));
    list
}

fn detect_pandoc(custom: Option<&str>) -> Option<(PathBuf, String)> {
    let mut candidates = Vec::new();
    if let Some(c) = custom {
        let trimmed = c.trim();
        if !trimmed.is_empty() {
            candidates.push(PathBuf::from(trimmed));
        }
    }
    candidates.extend(candidate_pandoc_paths());

    for cand in candidates {
        if let Ok(output) = Command::new(&cand).arg("--version").output() {
            if output.status.success() {
                let first_line = String::from_utf8_lossy(&output.stdout)
                    .lines()
                    .next()
                    .unwrap_or("pandoc")
                    .trim()
                    .to_string();
                let resolved = if cand.is_absolute() {
                    cand
                } else {
                    resolve_in_path(&cand.to_string_lossy()).unwrap_or(cand)
                };
                return Some((resolved, first_line));
            }
        }
    }
    None
}

fn resolve_in_path(bin: &str) -> Option<PathBuf> {
    let output = Command::new("which").arg(bin).output().ok()?;
    if output.status.success() {
        let p = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if !p.is_empty() {
            return Some(PathBuf::from(p));
        }
    }
    None
}

fn candidate_pdf_browsers() -> Vec<PathBuf> {
    vec![
        PathBuf::from("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
        PathBuf::from("/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"),
        PathBuf::from("/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"),
        PathBuf::from("/Applications/Chromium.app/Contents/MacOS/Chromium"),
        PathBuf::from("google-chrome"),
        PathBuf::from("chromium"),
        PathBuf::from("chromium-browser"),
        PathBuf::from("msedge"),
    ]
}

fn detect_pdf_browser() -> Option<(PathBuf, String)> {
    for cand in candidate_pdf_browsers() {
        if cand.is_absolute() && !cand.exists() {
            continue;
        }
        if let Ok(output) = Command::new(&cand).arg("--version").output() {
            if output.status.success() {
                let version = String::from_utf8_lossy(&output.stdout)
                    .trim()
                    .to_string();
                return Some((cand, version));
            }
        }
    }
    None
}

fn ensure_parent_dir(path: &Path) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() && !parent.exists() {
            fs::create_dir_all(parent).map_err(|e| format!("无法创建输出目录: {}", e))?;
        }
    }
    Ok(())
}

#[tauri::command]
pub fn check_pandoc_status() -> ToolStatus {
    match detect_pandoc(None) {
        Some((path, version)) => ToolStatus {
            available: true,
            path: Some(path.to_string_lossy().to_string()),
            version: Some(version),
        },
        None => ToolStatus {
            available: false,
            path: None,
            version: None,
        },
    }
}

#[tauri::command]
pub fn check_pdf_engine_status() -> ToolStatus {
    match detect_pdf_browser() {
        Some((path, version)) => ToolStatus {
            available: true,
            path: Some(path.to_string_lossy().to_string()),
            version: Some(version),
        },
        None => ToolStatus {
            available: false,
            path: None,
            version: None,
        },
    }
}

#[tauri::command]
pub fn export_html(options: HtmlExportOptions) -> Result<ExportResult, String> {
    let out = PathBuf::from(&options.output_path);
    ensure_parent_dir(&out)?;
    fs::write(&out, options.html_document.as_bytes())
        .map_err(|e| format!("写入 HTML 失败: {}", e))?;
    let size = fs::metadata(&out).map(|m| m.len()).unwrap_or(0);
    Ok(ExportResult {
        output_path: options.output_path,
        size_bytes: size,
        engine: "MDnote Native HTML Exporter".to_string(),
    })
}

#[tauri::command]
pub fn export_pdf(options: PdfExportOptions) -> Result<ExportResult, String> {
    let (browser_path, browser_ver) = detect_pdf_browser().ok_or_else(|| {
        "未检测到可用的 PDF 渲染引擎（Google Chrome / Microsoft Edge / Chromium）。请安装其中一个浏览器，或使用“打印 → 存储为 PDF”。".to_string()
    })?;

    let out = PathBuf::from(&options.output_path);
    ensure_parent_dir(&out)?;

    let temp_dir = std::env::temp_dir();
    let temp_html = temp_dir.join(format!("mdnote-pdf-{}.html", Uuid::new_v4()));
    let page_size = options.page_size.unwrap_or_else(|| "A4".to_string());
    let base_tag = options
        .base_dir
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(|d| format!("<base href=\"file://{}/\"/>", d.trim_end_matches('/')))
        .unwrap_or_default();
    let injected_head = format!(
        "{}<style>@page {{ size: {}; margin: 16mm 14mm; }}</style>",
        base_tag, page_size
    );
    let final_html = if let Some(idx) = options.html_document.find("</head>") {
        let mut s = String::with_capacity(options.html_document.len() + injected_head.len());
        s.push_str(&options.html_document[..idx]);
        s.push_str(&injected_head);
        s.push_str(&options.html_document[idx..]);
        s
    } else {
        format!("{}{}", injected_head, options.html_document)
    };

    fs::write(&temp_html, final_html.as_bytes())
        .map_err(|e| format!("写入临时 HTML 失败: {}", e))?;

    let file_url = format!("file://{}", temp_html.to_string_lossy());
    let print_arg = format!("--print-to-pdf={}", out.to_string_lossy());

    let output = Command::new(&browser_path)
        .args([
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--no-pdf-header-footer",
            &print_arg,
            &file_url,
        ])
        .output();

    let _ = fs::remove_file(&temp_html);

    let output = output.map_err(|e| format!("启动 PDF 渲染引擎失败: {}", e))?;
    if !output.status.success() || !out.exists() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("导出 PDF 失败: {}", stderr.trim()));
    }

    let size = fs::metadata(&out).map(|m| m.len()).unwrap_or(0);
    Ok(ExportResult {
        output_path: options.output_path,
        size_bytes: size,
        engine: format!("Headless Chromium ({})", browser_ver),
    })
}

#[tauri::command]
pub fn export_docx_pandoc(options: DocxExportOptions) -> Result<ExportResult, String> {
    let (pandoc_path, pandoc_ver) =
        detect_pandoc(options.pandoc_path.as_deref()).ok_or_else(|| {
            "未检测到 Pandoc。请通过 Homebrew 安装：`brew install pandoc` 后重试。".to_string()
        })?;

    let out = PathBuf::from(&options.output_path);
    ensure_parent_dir(&out)?;

    let temp_dir = std::env::temp_dir();
    let temp_md = temp_dir.join(format!("mdnote-pandoc-{}.md", Uuid::new_v4()));
    fs::write(&temp_md, options.markdown.as_bytes())
        .map_err(|e| format!("写入临时 Markdown 失败: {}", e))?;

    let mut cmd = Command::new(&pandoc_path);
    cmd.arg(&temp_md)
        .arg("--from=gfm+footnotes+tex_math_dollars+yaml_metadata_block")
        .arg("--to=docx")
        .arg("--standalone")
        .arg("-o")
        .arg(&out);

    if options.toc {
        cmd.arg("--toc");
    }
    if options.number_sections {
        cmd.arg("--number-sections");
    }
    if let Some(ref ref_doc) = options.reference_doc {
        let trimmed = ref_doc.trim();
        if !trimmed.is_empty() && Path::new(trimmed).exists() {
            cmd.arg(format!("--reference-doc={}", trimmed));
        }
    }
    if let Some(ref src_dir) = options.source_dir {
        let trimmed = src_dir.trim();
        if !trimmed.is_empty() && Path::new(trimmed).is_dir() {
            cmd.arg(format!("--resource-path={}", trimmed));
            cmd.current_dir(trimmed);
        }
    }

    let output = cmd.output();
    let _ = fs::remove_file(&temp_md);

    let output = output.map_err(|e| format!("启动 Pandoc 失败: {}", e))?;
    if !output.status.success() || !out.exists() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("Pandoc 导出 Word 失败: {}", stderr.trim()));
    }

    let size = fs::metadata(&out).map(|m| m.len()).unwrap_or(0);
    Ok(ExportResult {
        output_path: options.output_path,
        size_bytes: size,
        engine: pandoc_ver,
    })
}
