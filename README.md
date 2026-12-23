# MDnote

<p align="center">
  <strong>轻量、纯净、专注写作的 macOS Markdown 阅读与编辑器</strong><br/>
  Lightweight, distraction-free macOS Markdown reader & editor built with <strong>TypeScript + Rust (Tauri v2)</strong>.
</p>

<p align="center">
  <a href="https://github.com/stormaker/MDnote/releases/latest"><strong>⬇ 下载最新版本 (macOS Apple Silicon DMG)</strong></a>
  &nbsp;·&nbsp;
  <a href="#功能亮点">功能亮点</a>
  &nbsp;·&nbsp;
  <a href="#快速开始">快速开始</a>
  &nbsp;·&nbsp;
  <a href="#快捷键">快捷键</a>
  &nbsp;·&nbsp;
  <a href="#english">English</a>
</p>

---

## 为什么做 MDnote？

- **极小体积，秒开**：基于系统原生 `WKWebView` + `Rust` 外壳构建，安装包仅约 **5 MB（DMG）/ 11 MB（App）**。
- **纯净写作体验**：无多余工具栏和状态干扰，启动即空白白纸；支持 **所见即所得** 与 **源代码** 双模式一键切换（`⌘/`）。
- **完全离线可用**：内置 **KaTeX** 数学公式与 **Mermaid** 流程图/时序图渲染，无需联网即可预览与编辑。
- **数据完全归你所有**：标准本地 `.md` 文件、静默自动保存（Live Save）、配置自动持久化到可读 JSON 文件。

## 功能亮点

- **双模式编辑**：所见即所得实时预览（WYSIWYG） + 源代码模式（`⌘/` 或底栏 `</>` 切换）。
- **完整 Markdown 渲染**：标题、粗体/斜体/删除线、引用、任务清单、行内代码、代码块高亮、**GFM 表格（支持单元格内嵌 Markdown 语法）**。
- **数学公式 & 图表**：
  - 离线 **KaTeX**（行内 `$...$` / 块级 `$$...$$`）
  - 离线 **Mermaid**（流程图 `flowchart`、时序图 `sequenceDiagram`、类图、状态图、甘特图、ER 图等）
- **分级目录 (TOC)**：左侧可折叠大纲树（点击跳转标题） + 文档内 `[TOC]` 实时渲染。
- **图片自动归档**：剪贴板粘贴图片（`⌘V`）时，自动在当前文档根目录创建 `assets/` 并保存，使用相对路径引用且直接显示。
- **一键导出**：
  - **HTML**（独立单文件，内嵌主题样式、KaTeX 公式与代码高亮）
  - **PDF**（调用本机 Chrome / Edge / Chromium 无头渲染，支持 A4 / Letter）
  - **Word (`.docx`)**（调用 **Pandoc**，支持目录、章节编号、自定义参考模板与原生公式）
- **主题系统**：内置 `Github`、`Newsprint`、`Night`、`Gothic`、`Pixyll`、`Whitey`，并支持通过菜单栏「**主题 → 导入主题…**」导入自定义 `.css` 主题及可选 `.js` 脚本。
- **macOS 原生细节**：
  - 文件类型关联（双击 `.md` 或「打开方式 → MDnote」直接打开）
  - 原生菜单栏「**文件 → 最近打开**」
  - 双击标题栏文件名原地重命名
  - 关闭窗口未保存确认（保存 / 不保存 / 取消）
  - 字体缩放（`⌘=` / `⌘-` / `⇧⌘0`）
  - 多语言界面（**简体中文 / 繁體中文 / English**）
  - IconPark 统一线性图标（`@icon-park/svg`）

---

## 快速开始

### 1. 安装

1. 前往 [Releases 页面](https://github.com/stormaker/MDnote/releases/latest) 下载 `MDnote_*_aarch64.dmg`。
2. 双击打开 DMG，将 **MDnote.app** 拖入 **Applications（应用程序）**。
3. 首次打开若 macOS 提示未签名拦截，在终端执行一次：
   ```bash
   xattr -cr /Applications/MDnote.app
   ```

### 2. 导出依赖（可选）

- **导出 Word (`.docx`)**：安装 Pandoc
  ```bash
  brew install pandoc
  ```
- **导出 PDF**：本机安装有 **Google Chrome / Microsoft Edge / Chromium** 任意一款即可自动识别。

### 3. 配置文件位置

所有偏好设置自动持久化至：
```text
~/Library/Application Support/mdnote/settings.json
```
你也可以在应用内打开 **MDnote → 设置（`⌘,`）→ 通用**，点击路径直接用 Finder 定位打开。

---

## 快捷键

| 操作 | 快捷键 |
| :--- | :--- |
| 显示 / 隐藏侧边栏 | `⇧⌘L` |
| 大纲 / 文件树 / 搜索 | `^⌘1` / `^⌘3` / `⇧⌘F` |
| 切换源代码 / 所见即所得 | `⌘/` |
| 一级 ~ 六级标题 / 正文段落 | `⌘1` ~ `⌘6` / `⌘0` |
| 引用 / 有序 / 无序 / 任务列表 | `⌥⌘Q` / `⌥⌘O` / `⌥⌘U` / `⌥⌘X` |
| 放大 / 缩小 / 重置字体 | `⌘=` / `⌘-` / `⇧⌘0` |
| 专注模式 | `F8` |
| 导出设置 | `⌘E` |
| 偏好设置 | `⌘,` |
| 新建 / 打开 / 打开文件夹 / 保存 | `⌘N` / `⌘O` / `⇧⌘O` / `⌘S` |

---

## 常见问题 (FAQ)

- **粘贴图片后保存在哪里？**
  保存在当前文档根目录的 `assets/` 文件夹中（可在 **设置 → 图像** 自定义目录名）。
- **如何插入目录或 Mermaid 图表？**
  在文档中直接输入 `[TOC]` 或 ` ```mermaid ... ``` `；也可在编辑区右键打开级联菜单选择 **插入**。
- **如何切换主题或导入自定义 CSS？**
  在顶部原生菜单栏点击 **主题** 即可切换或选择 **导入主题…**。

---

## 本地开发与构建

```bash
# 安装依赖
npm install

# 开发模式
npm run dev

# 仅构建前端
npm run build

# 打包 macOS .app 与 .dmg
npx tauri build --bundles app,dmg
```

---

## English

**MDnote** is a lightweight (~5 MB DMG / ~11 MB App), distraction-free Markdown reader and editor for macOS built with **TypeScript + Rust (Tauri v2 / native WKWebView)**.

- **Dual Editing Modes**: Live Preview (WYSIWYG) and Source Code Mode (`⌘/`).
- **Offline Rich Rendering**: GFM tables (with inline Markdown inside cells), **KaTeX** math (`$...$` / `$$...$$`), **Mermaid** diagrams (flowcharts, sequence diagrams, etc.), and `[TOC]`.
- **Export**: Standalone **HTML**, **PDF** (via headless Chrome/Edge/Chromium), and **Word (`.docx`)** via **Pandoc**.
- **Themes & i18n**: `Github`, `Newsprint`, `Night`, `Gothic`, `Pixyll`, `Whitey` + custom CSS/JS import; **简体中文 / 繁體中文 / English**.
- **Native macOS Integration**: `.md` file associations, Open Recent, inline titlebar rename on double-click, Live Save, unsaved close prompt, and JSON config persistence (`~/Library/Application Support/mdnote/settings.json`).

Download the latest macOS Apple Silicon DMG from [Releases](https://github.com/stormaker/MDnote/releases/latest).
If Gatekeeper blocks the unsigned local build, run:

```bash
xattr -cr /Applications/MDnote.app
```

---

## License

MIT
