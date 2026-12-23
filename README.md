# MDnote

Lightweight, distraction-free desktop Markdown reader and editor for macOS, built with **TypeScript + Rust (Tauri v2 / native WKWebView)**.

## Features

- **Dual Mode Editing**: Live Preview (WYSIWYG) and Source Code Mode (`⌘/` or footer `</>`)
- **Minimal macOS UI**: Integrated overlay titlebar, collapsible sidebar (`⇧⌘L`), hierarchical outline tree (`^⌘1`), file tree (`^⌘3`), and workspace search (`⇧⌘F`)
- **Table of Contents (`[TOC]`)**: Live nested TOC rendering both in-document and in exports
- **Math & Tables**: Offline **KaTeX** math (`$...$` / `$$...$$`) and live **GFM table** rendering
- **CSS / JS Themes**: Built-in `Github`, `Newsprint`, `Night`, plus importable CSS themes and optional companion JS scripts
- **Image Paste to `assets/`**: Paste clipboard images directly to `<root>/assets/` with relative paths
- **Export**:
  - Standalone **HTML** (theme CSS + KaTeX + syntax highlighting)
  - **PDF** (Headless Chrome/Edge/Chromium, A4 / Letter)
  - **Word (`.docx`)** via **Pandoc** (TOC, section numbering, reference template, native equations)
- **Live Save & Persistence**: Silent auto-save while editing; all settings persisted to `~/Library/Application Support/mdnote/settings.json`
- **Multi-language (i18n)**: 简体中文 / 繁體中文 / English
- **Font Zoom**: `⌘=` / `⌘-` / `⇧⌘0`
- **Icons**: [IconPark](https://iconpark.oceanengine.com/official) (`@icon-park/svg`)

## Keyboard Shortcuts

| Action | Shortcut |
| :--- | :--- |
| Toggle Sidebar | `⇧⌘L` |
| Outline / File Tree / Search | `^⌘1` / `^⌘3` / `⇧⌘F` |
| Source / Live Preview | `⌘/` |
| Headings 1–6 / Paragraph | `⌘1`–`⌘6` / `⌘0` |
| Quote / Ordered / Unordered / Task | `⌥⌘Q` / `⌥⌘O` / `⌥⌘U` / `⌥⌘X` |
| Font Zoom In / Out / Reset | `⌘=` / `⌘-` / `⇧⌘0` |
| Focus Mode | `F8` |
| Export Settings | `⌘E` |
| Preferences | `⌘,` |

## Development

```bash
npm install
npm run dev
npm run build
npx tauri build --bundles app,dmg
```

### Prerequisites
- Node.js 20+
- Rust (`rustup`)
- Optional: `pandoc` (`brew install pandoc`) for Word `.docx` export
- Optional: Google Chrome / Microsoft Edge / Chromium for direct PDF export
