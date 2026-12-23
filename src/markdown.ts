import MarkdownIt from "markdown-it";
// @ts-expect-error plugin has no bundled types
import footnote from "markdown-it-footnote";
// @ts-expect-error plugin has no bundled types
import taskLists from "markdown-it-task-lists";
import hljs from "highlight.js";
import DOMPurify from "dompurify";
import katex from "katex";
import katexCss from "katex/dist/katex.min.css?inline";
import type { CustomThemeInfo, OutlineItem, ThemeId } from "./types";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .replace(/\s+/g, "-") || "section"
  );
}

/**
 * Render LaTeX formula to HTML using KaTeX (offline, zero external network requests).
 */
export function renderKatex(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      output: "htmlAndMathml",
      trust: false,
    });
  } catch {
    return `<code class="katex-fallback">${escapeHtml(tex)}</code>`;
  }
}

/**
 * Lightweight markdown-it plugin for inline `$...$` and block `$$...$$` math.
 */
function markdownItKatex(mdInstance: MarkdownIt): void {
  // Inline math: $...$
  mdInstance.inline.ruler.after("escape", "math_inline", (state, silent) => {
    if (state.src[state.pos] !== "$") return false;
    // Ignore $$ (handled by block or double-dollar inline)
    if (state.src[state.pos + 1] === "$") return false;
    const start = state.pos + 1;
    let end = start;
    while ((end = state.src.indexOf("$", end)) !== -1) {
      let backslashes = 0;
      let i = end - 1;
      while (i >= start && state.src[i] === "\\") {
        backslashes++;
        i--;
      }
      if (backslashes % 2 === 0) break;
      end++;
    }
    if (end === -1 || end === start) return false;
    const content = state.src.slice(start, end);
    if (content.startsWith(" ") && content.endsWith(" ")) return false;
    if (!silent) {
      const token = state.push("math_inline", "math", 0);
      token.markup = "$";
      token.content = content;
    }
    state.pos = end + 1;
    return true;
  });

  // Block math: $$ ... $$
  mdInstance.block.ruler.after(
    "blockquote",
    "math_block",
    (state, startLine, endLine, silent) => {
      const pos = state.bMarks[startLine] + state.tShift[startLine];
      const max = state.eMarks[startLine];
      const lineText = state.src.slice(pos, max).trim();
      if (!lineText.startsWith("$$")) return false;
      if (silent) return true;

      // Single-line $$...$$
      if (lineText.length > 4 && lineText.endsWith("$$")) {
        const token = state.push("math_block", "math", 0);
        token.block = true;
        token.content = lineText.slice(2, -2).trim();
        token.map = [startLine, startLine + 1];
        token.markup = "$$";
        state.line = startLine + 1;
        return true;
      }

      let nextLine = startLine + 1;
      let found = false;
      const lines: string[] = [];
      const firstRest = lineText.slice(2).trim();
      if (firstRest) lines.push(firstRest);

      while (nextLine < endLine) {
        const lp = state.bMarks[nextLine] + state.tShift[nextLine];
        const lm = state.eMarks[nextLine];
        const lt = state.src.slice(lp, lm).trim();
        if (lt.endsWith("$$")) {
          const before = lt.slice(0, -2).trim();
          if (before) lines.push(before);
          found = true;
          nextLine++;
          break;
        }
        lines.push(state.src.slice(state.bMarks[nextLine], state.eMarks[nextLine]));
        nextLine++;
      }

      if (!found) return false;
      const token = state.push("math_block", "math", 0);
      token.block = true;
      token.content = lines.join("\n");
      token.map = [startLine, nextLine];
      token.markup = "$$";
      state.line = nextLine;
      return true;
    },
    { alt: ["paragraph", "reference", "blockquote", "list"] }
  );

  mdInstance.renderer.rules.math_inline = (tokens, idx) =>
    renderKatex(tokens[idx].content, false);
  mdInstance.renderer.rules.math_block = (tokens, idx) =>
    `<div class="mdnote-math-block">${renderKatex(tokens[idx].content, true)}</div>\n`;
}

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
  breaks: false,
  highlight(str: string, lang: string): string {
    if (lang && hljs.getLanguage(lang)) {
      try {
        const highlighted = hljs.highlight(str, {
          language: lang,
          ignoreIllegals: true,
        }).value;
        return `<pre class="hljs"><code class="language-${escapeHtml(lang)}">${highlighted}</code></pre>`;
      } catch {
        // fall through
      }
    }
    return `<pre class="hljs"><code>${escapeHtml(str)}</code></pre>`;
  },
})
  .use(footnote)
  .use(taskLists, { enabled: false, label: true })
  .use(markdownItKatex);

export interface RenderResult {
  html: string;
  outline: OutlineItem[];
}

export function renderInlineMarkdown(source: string): string {
  const raw = md.renderInline(source);
  return DOMPurify.sanitize(raw, {
    USE_PROFILES: { html: true, mathMl: true, svg: true },
    ADD_TAGS: ["math", "semantics", "mrow", "mi", "mo", "mn", "msup", "msub", "mfrac", "msqrt", "mroot", "mover", "munder", "mtable", "mtr", "mtd", "mtext", "mspace", "annotation"],
    ADD_ATTR: ["target", "rel", "class", "id", "style", "aria-hidden", "encoding", "xmlns", "display"],
  });
}

export function renderMarkdown(source: string): RenderResult {
  const rawHtml = md.render(source);
  const sanitized = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true, mathMl: true, svg: true },
    ADD_TAGS: ["math", "semantics", "mrow", "mi", "mo", "mn", "msup", "msub", "mfrac", "msqrt", "mroot", "mover", "munder", "mtable", "mtr", "mtd", "mtext", "mspace", "annotation"],
    ADD_ATTR: ["target", "rel", "class", "id", "type", "checked", "disabled", "style", "aria-hidden", "encoding", "xmlns", "display"],
  });

  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitized, "text/html");
  const outline: OutlineItem[] = [];
  const usedIds = new Map<string, number>();

  doc.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach((el) => {
    const level = Number(el.tagName.slice(1));
    const text = (el.textContent ?? "").trim();
    if (!text) return;
    const base = slugify(text);
    const count = usedIds.get(base) ?? 0;
    usedIds.set(base, count + 1);
    const id = count === 0 ? base : `${base}-${count}`;
    el.id = id;
    outline.push({ id, level, text });
  });

  // Replace standalone [TOC] paragraphs with a hierarchical nested Table of Contents
  const tocHtml = buildNestedTocHtml(outline);
  doc.querySelectorAll("p").forEach((p) => {
    const trimmed = (p.textContent ?? "").trim();
    if (/^\[toc\]$/i.test(trimmed)) {
      const wrapper = doc.createElement("nav");
      wrapper.className = "mdnote-toc";
      wrapper.innerHTML = tocHtml;
      p.replaceWith(wrapper);
    }
  });

  doc.querySelectorAll("a[href^='http']").forEach((a) => {
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener noreferrer");
  });

  return {
    html: doc.body.innerHTML,
    outline,
  };
}

function buildNestedTocHtml(outline: OutlineItem[]): string {
  if (outline.length === 0) {
    return `<div class="mdnote-toc-title">目录</div><div class="mdnote-toc-empty">暂无标题</div>`;
  }
  const minLevel = Math.min(...outline.map((o) => o.level));
  let html = `<div class="mdnote-toc-title">目录</div>`;
  let prevLevel = minLevel - 1;
  for (const item of outline) {
    const lvl = item.level;
    if (lvl > prevLevel) {
      html += "<ul>".repeat(lvl - prevLevel);
    } else if (lvl < prevLevel) {
      html += "</li>" + "</ul></li>".repeat(prevLevel - lvl);
    } else {
      html += "</li>";
    }
    html += `<li><a href="#${escapeHtml(item.id)}">${escapeHtml(item.text)}</a>`;
    prevLevel = lvl;
  }
  html += "</li>" + "</ul>".repeat(prevLevel - (minLevel - 1));
  return html;
}

export function countWords(text: string): {
  words: number;
  chars: number;
  lines: number;
  minutes: number;
} {
  const lines = text.length === 0 ? 0 : text.split(/\r?\n/).length;
  const chars = text.replace(/\s+/g, "").length;
  const cjkCount = (text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) ?? []).length;
  const latinWords = (
    text.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, " ").match(/[A-Za-z0-9_'-]+/g) ?? []
  ).length;
  const words = cjkCount + latinWords;
  const minutes = Math.max(1, Math.ceil(words / 300));
  return { words, chars, lines, minutes };
}

function getExportThemeVars(theme: ThemeId): {
  bg: string;
  fg: string;
  muted: string;
  border: string;
  codeBg: string;
  quoteBorder: string;
  link: string;
  tableAlt: string;
  fontBody: string;
} {
  if (theme === "newsprint") {
    return {
      bg: "#f5f1e8",
      fg: "#2c2825",
      muted: "#6b6258",
      border: "#dcd3c4",
      codeBg: "#ebe4d6",
      quoteBorder: "#b59d7a",
      link: "#7f4f24",
      tableAlt: "#efe9dc",
      fontBody: '"Georgia", "Songti SC", "STSong", "Noto Serif CJK SC", serif',
    };
  }
  if (theme === "night") {
    return {
      bg: "#1f2430",
      fg: "#e6eaf0",
      muted: "#98a2b3",
      border: "#343b4c",
      codeBg: "#151922",
      quoteBorder: "#5b8af0",
      link: "#7aa2f7",
      tableAlt: "#262c3a",
      fontBody: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif',
    };
  }
  return {
    bg: "#ffffff",
    fg: "#24292f",
    muted: "#57606a",
    border: "#d8dee4",
    codeBg: "#f6f8fa",
    quoteBorder: "#0969da",
    link: "#0969da",
    tableAlt: "#f6f8fa",
    fontBody: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", "Noto Sans CJK SC", sans-serif',
  };
}

export function buildStandaloneHtml(options: {
  title: string;
  markdown: string;
  theme: ThemeId;
  includeToc: boolean;
  customTheme?: CustomThemeInfo | null;
}): string {
  const { html, outline } = renderMarkdown(options.markdown);
  const t = getExportThemeVars(options.theme);
  const tocHtml =
    options.includeToc && outline.length > 0
      ? `<nav class="export-toc">
          <div class="export-toc-title">目录</div>
          <ul>
            ${outline
              .map(
                (item) =>
                  `<li class="toc-level-${item.level}"><a href="#${escapeHtml(item.id)}">${escapeHtml(item.text)}</a></li>`
              )
              .join("\n")}
          </ul>
        </nav>`
      : "";

  const customCssBlock = options.customTheme?.css_content
    ? `<style id="typora-custom-theme">\n${options.customTheme.css_content}\n</style>`
    : "";
  const customJsBlock = options.customTheme?.js_content
    ? `<script id="typora-custom-script">\n${options.customTheme.js_content}\n</script>`
    : "";

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(options.title)}</title>
  <style>${katexCss}</style>
  <style>
    :root { color-scheme: ${options.theme === "night" ? "dark" : "light"}; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 40px 24px 64px;
      background: ${t.bg};
      color: ${t.fg};
      font-family: ${t.fontBody};
      font-size: 16px;
      line-height: 1.72;
      -webkit-font-smoothing: antialiased;
    }
    #write {
      max-width: 820px;
      margin: 0 auto;
    }
    h1, h2, h3, h4, h5, h6 {
      margin: 1.5em 0 0.6em;
      font-weight: 700;
      line-height: 1.3;
      page-break-after: avoid;
    }
    h1 { font-size: 2em; padding-bottom: 0.3em; border-bottom: 1px solid ${t.border}; margin-top: 0; }
    h2 { font-size: 1.5em; padding-bottom: 0.25em; border-bottom: 1px solid ${t.border}; }
    h3 { font-size: 1.25em; }
    p { margin: 0.8em 0; }
    a { color: ${t.link}; text-decoration: none; }
    a:hover { text-decoration: underline; }
    blockquote {
      margin: 1em 0;
      padding: 0.4em 1em;
      border-left: 4px solid ${t.quoteBorder};
      color: ${t.muted};
      background: ${t.codeBg};
      border-radius: 0 6px 6px 0;
    }
    code {
      font-family: "JetBrains Mono", "SFMono-Regular", Menlo, Consolas, monospace;
      font-size: 0.88em;
      background: ${t.codeBg};
      padding: 0.15em 0.4em;
      border-radius: 4px;
    }
    pre.hljs {
      background: ${t.codeBg};
      border: 1px solid ${t.border};
      border-radius: 8px;
      padding: 14px 16px;
      overflow-x: auto;
      line-height: 1.55;
      page-break-inside: avoid;
    }
    pre.hljs code { background: transparent; padding: 0; font-size: 0.86em; }
    .hljs-keyword, .hljs-selector-tag { color: ${options.theme === "night" ? "#c792ea" : "#cf222e"}; font-weight: 600; }
    .hljs-string, .hljs-attr { color: ${options.theme === "night" ? "#c3e88d" : "#0a3069"}; }
    .hljs-comment { color: ${t.muted}; font-style: italic; }
    .hljs-number, .hljs-literal { color: ${options.theme === "night" ? "#f78c6c" : "#0550ae"}; }
    .hljs-title, .hljs-function { color: ${options.theme === "night" ? "#82aaff" : "#8250df"}; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 1.1em 0;
      page-break-inside: avoid;
    }
    th, td { border: 1px solid ${t.border}; padding: 8px 12px; text-align: left; }
    th { background: ${t.codeBg}; font-weight: 600; }
    tr:nth-child(even) td { background: ${t.tableAlt}; }
    img { max-width: 100%; border-radius: 6px; }
    hr { border: 0; border-top: 1px solid ${t.border}; margin: 1.8em 0; }
    ul.contains-task-list { list-style: none; padding-left: 0.2em; }
    .task-list-item input { margin-right: 0.45em; }
    .mdnote-math-block { margin: 1.1em 0; overflow-x: auto; text-align: center; page-break-inside: avoid; }
    .export-toc {
      border: 1px solid ${t.border};
      background: ${t.codeBg};
      border-radius: 8px;
      padding: 12px 18px;
      margin-bottom: 24px;
    }
    .export-toc-title { font-weight: 700; margin-bottom: 6px; font-size: 0.95em; color: ${t.muted}; }
    .export-toc ul { list-style: none; margin: 0; padding: 0; }
    .export-toc li { margin: 3px 0; font-size: 0.92em; }
    .export-toc li.toc-level-2 { padding-left: 14px; }
    .export-toc li.toc-level-3 { padding-left: 28px; }
    .export-toc li.toc-level-4,
    .export-toc li.toc-level-5,
    .export-toc li.toc-level-6 { padding-left: 42px; }
    @media print {
      body { padding: 0; }
      #write { max-width: 100%; }
      a { color: inherit; }
    }
  </style>
  ${customCssBlock}
</head>
<body>
  <div id="write" class="mdnote-export">
    ${tocHtml}
    ${html}
  </div>
  ${customJsBlock}
</body>
</html>`;
}
