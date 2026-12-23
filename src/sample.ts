export const WELCOME_MARKDOWN = `# 欢迎使用 MDnote

> 一款基于 **TypeScript + Rust (Tauri v2 / 原生 WKWebView)** 构建的轻量桌面 Markdown 阅读与编辑应用，支持直接导出 **HTML**、**PDF** 以及通过 **Pandoc 导出 Word (.docx)**。

## 核心架构

MDnote 借鉴了 Typora macOS 版的「原生壳 + WebView 编辑器」架构，但完全使用现代 **Rust + TypeScript** 重写：

- **Rust 原生能力层**：文件读写、目录树、工作区全文搜索、外部变更监听、原生菜单、HTML/PDF/Pandoc Word 导出引擎
- **TypeScript 前端层**：CodeMirror 6 源码编辑器、markdown-it 实时渲染、Highlight.js 代码高亮、DOMPurify 安全过滤、大纲自动提取

## 功能一览

| 功能模块 | 说明 | 快捷键 |
| :--- | :--- | :--- |
| 分栏实时预览 | 左侧源码编辑，右侧同步渲染 | 工具栏切换 |
| 源码编辑 / 纯阅读 | 自由切换专注写作与阅读视图 | \`Cmd + /\` |
| 侧边栏 | 文件树、文档大纲、全文搜索 | \`Cmd + \\\\\` |
| 专注模式 | 弱化非关键界面元素，沉浸写作 | \`Cmd + Shift + F\` |
| 导出中心 | 支持 HTML / PDF / Word (.docx) | \`Cmd + E\` |

## 数学公式（KaTeX 离线渲染）

行内公式示例：质能方程 $E = mc^2$，欧拉恒等式 $e^{i\pi} + 1 = 0$。

块级公式示例（导出为 PDF/HTML 时保持矢量渲染，Pandoc 导出 Word 时自动转换为原生公式）：

$$
\int_{-\infty}^{+\infty} e^{-x^2}\,dx = \sqrt{\pi}
$$

## 代码高亮示例

\`\`\`rust
// Rust 能力层：调用 Pandoc 将 Markdown 导出为 Word (.docx)
pub fn export_docx_pandoc(options: DocxExportOptions) -> Result<ExportResult, String> {
    let mut cmd = std::process::Command::new(&pandoc_path);
    cmd.args(["--from=gfm+footnotes+tex_math_dollars", "--to=docx", "--standalone"]);
    Ok(result)
}
\`\`\`

\`\`\`typescript
// TypeScript 桥接层：类型安全地调用原生能力
const res = await bridge.exportDocxPandoc({
  outputPath: "/path/to/note.docx",
  markdown: currentContent,
  toc: true,
  numberSections: false,
});
\`\`\`

## 任务清单

- [x] 原生 Rust 外壳（Tauri v2 + WKWebView）
- [x] TypeScript + CodeMirror 6 编辑器
- [x] 导出独立 HTML 文档（内置当前主题样式）
- [x] 导出 PDF（Headless Chromium / A4 与 Letter）
- [x] 通过 Pandoc 导出 Word (.docx)（支持目录 / 编号 / 参考模板）

## 引用与脚注示例

Markdown 让写作回归内容本身[^1]。点击右上角 **「导出」** 按钮，即可将本文直接导出为 HTML、PDF 或 Word 文档。

[^1]: 你可以在侧边栏打开任意文件夹，实时浏览、搜索并编辑其中的 Markdown 笔记。
`;
