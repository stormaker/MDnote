import "./styles.css";
import "katex/dist/katex.min.css";
import { convertFileSrc } from "@tauri-apps/api/core";
import { bridge } from "./bridge";
import { MarkdownEditor } from "./editor";
import { buildStandaloneHtml, countWords, renderMarkdown } from "./markdown";
import { WELCOME_MARKDOWN } from "./sample";
import { icons } from "./icons";
import { setLocale, t, type Locale } from "./i18n";
import { closeDiagramLightbox } from "./diagramModal";
import {
  getCachedSettingsPath,
  loadSettings,
  loadSettingsFromDisk,
  resetSettings,
  saveSettings,
  type AppSettings,
} from "./settings";
import type {
  CustomThemeInfo,
  FileEntry,
  OutlineItem,
  SidebarTab,
  ThemeId,
  ToolStatus,
  ViewMode,
} from "./types";

interface AppState {
  currentPath: string | null;
  currentFolder: string | null;
  content: string;
  savedContent: string;
  theme: ThemeId;
  mode: ViewMode;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  focusMode: boolean;
  files: FileEntry[];
  outline: OutlineItem[];
  collapsedHeadings: Set<string>;
  customThemes: CustomThemeInfo[];
  pandocStatus: ToolStatus | null;
  pdfEngineStatus: ToolStatus | null;
  referenceDoc: string | null;
}

const state: AppState = {
  currentPath: null,
  currentFolder: null,
  content: WELCOME_MARKDOWN,
  savedContent: WELCOME_MARKDOWN,
  theme: (localStorage.getItem("mdnote-theme") as ThemeId) || "github",
  mode: localStorage.getItem("mdnote-mode") === "source" ? "source" : "wysiwyg",
  sidebarOpen: true,
  sidebarTab: "outline",
  focusMode: false,
  files: [],
  outline: [],
  collapsedHeadings: new Set<string>(),
  customThemes: [],
  pandocStatus: null,
  pdfEngineStatus: null,
  referenceDoc: null,
};

let editor: MarkdownEditor;
let renderTimer: number | null = null;
let autoSaveTimer: number | null = null;
let toastTimer: number | null = null;
let appSettings: AppSettings = loadSettings();
type PrefsTab = "file" | "editor" | "image" | "markdown" | "export" | "appearance" | "general";
let activePrefsTab: PrefsTab = "file";

function applyI18nToShell(): void {
  const m = t();
  const setText = (sel: string, text: string) => {
    const el = document.querySelector(sel);
    if (el) el.textContent = text;
  };
  const setTitle = (sel: string, text: string) => {
    const el = document.querySelector<HTMLElement>(sel);
    if (el) el.title = text;
  };
  setText('[data-sidebar-tab="files"] span', m.tabFiles);
  setText('[data-sidebar-tab="recent"] span', appSettings.language === "en" ? "Recent" : "最近");
  setText('[data-sidebar-tab="outline"] span', m.tabOutline);
  setText('[data-sidebar-tab="search"] span', m.tabSearch);
  setText('#btn-open-folder-foot span', m.openFolder);
  setTitle('#btn-sidebar-collapse', `${m.collapseSidebar} (⇧⌘L)`);
  setTitle('#btn-sidebar', `${m.toggleSidebar} (⇧⌘L)`);
  setTitle('#btn-toggle-source', `${m.toggleSource} (⌘/)`);

  // Context menu labels
  const ctxMap: Record<string, string> = {
    cut: m.ctxCut, copy: m.ctxCopy, paste: m.ctxPaste, "copy-html": m.ctxCopyHtml,
    h1: m.ctxH1, h2: m.ctxH2, h3: m.ctxH3, h4: m.ctxH4, h5: m.ctxH5, h6: m.ctxH6,
    quote: m.ctxQuote, ol: m.ctxOl, ul: m.ctxUl, task: m.ctxTask, para: m.ctxPara,
    bold: m.ctxBold, italic: m.ctxItalic, strike: m.ctxStrike, code: m.ctxCode, link: m.ctxLink,
    "insert-toc": m.ctxToc, "insert-table": m.ctxTable, "insert-math": m.ctxMath,
    "insert-code": m.ctxCodeBlock, "insert-image": m.ctxImage, "insert-hr": m.ctxHr,
    "mode-wysiwyg": m.ctxWysiwyg, "mode-source": m.ctxSource,
    "export-html": m.ctxExportHtml, "export-pdf": m.ctxExportPdf, "export-docx": m.ctxExportDocx,
  };
  for (const [key, label] of Object.entries(ctxMap)) {
    const span = document.querySelector(`[data-ctx="${key}"] > span:first-child`);
    if (span) span.textContent = label;
  }

  // Preferences nav labels
  setText('[data-prefs-tab="file"] span', m.prefsFile);
  setText('[data-prefs-tab="editor"] span', m.prefsEditor);
  setText('[data-prefs-tab="image"] span', m.prefsImage);
  setText('[data-prefs-tab="markdown"] span', m.prefsMarkdown);
  setText('[data-prefs-tab="export"] span', m.prefsExport);
  setText('[data-prefs-tab="appearance"] span', m.prefsAppearance);
  setText('[data-prefs-tab="general"] span', m.prefsGeneral);
  const prefsSearch = document.getElementById("prefs-search") as HTMLInputElement | null;
  if (prefsSearch) prefsSearch.placeholder = m.prefsSearch;

  updateTitleAndBadge();
  updateStatusBar();
  renderSidebarBody();
}

function adjustFontSize(delta: number): void {
  const next = Math.max(10, Math.min(36, appSettings.fontSize + delta));
  if (next === appSettings.fontSize) return;
  appSettings.fontSize = next;
  saveSettings(appSettings);
  applySettingsToUI();
  showToast(`字体大小：${next}px`);
}

function resetFontSize(): void {
  appSettings.fontSize = 16;
  saveSettings(appSettings);
  applySettingsToUI();
  showToast("字体大小已重置为 16px");
}

function applySettingsToUI(): void {
  const root = document.documentElement;
  root.style.setProperty("--editor-font-size", `${appSettings.fontSize}px`);
  root.style.setProperty("--editor-line-height", String(appSettings.lineHeight));
  root.style.setProperty("--content-max-width", `${appSettings.contentMaxWidth}px`);
}

const DRAFT_KEY = "mdnote-live-draft";

function setSaveStatus(_text: string): void {
  // Intentionally silent in the UI to avoid distracting the user while writing.
}

function scheduleLiveSave(): void {
  if (!appSettings.liveSaveEnabled) return;
  if (autoSaveTimer) window.clearTimeout(autoSaveTimer);
  if (state.currentPath) {
    setSaveStatus("正在保存…");
    autoSaveTimer = window.setTimeout(async () => {
      const target = state.currentPath;
      if (!target || state.content === state.savedContent) {
        setSaveStatus("已保存");
        return;
      }
      try {
        await bridge.writeFile(target, state.content);
        state.savedContent = state.content;
        localStorage.removeItem(DRAFT_KEY);
        updateTitleAndBadge();
        setSaveStatus("已自动保存");
      } catch (err) {
        setSaveStatus("自动保存失败");
        showToast(`自动保存失败: ${String(err)}`, true);
      }
    }, Math.max(200, appSettings.liveSaveDelayMs));
  } else {
    // Unsaved new document: live-save draft to localStorage so nothing is ever lost
    setSaveStatus("草稿暂存中…");
    autoSaveTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, state.content);
        setSaveStatus("草稿已自动暂存");
      } catch {
        setSaveStatus("");
      }
    }, 450);
  }
}

function baseName(path: string | null): string {
  if (!path) return t().untitled;
  return path.split(/[\\/]/).pop() || path;
}

function dirName(path: string | null): string | null {
  if (!path) return null;
  const idx = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return idx > 0 ? path.slice(0, idx) : null;
}

function stripExt(name: string): string {
  return name.replace(/\.[^.]+$/, "");
}

function isDirty(): boolean {
  return state.content !== state.savedContent;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function showToast(msg: string, isError = false): void {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle("error", isError);
  el.classList.add("show");
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.classList.remove("show");
  }, isError ? 5000 : 3000);
}

function startInlineRename(): void {
  const titleEl = document.getElementById("doc-title");
  if (!titleEl || titleEl.querySelector("input")) return;
  const currentName = state.currentPath ? baseName(state.currentPath) : t().untitled;
  const initialVal = state.currentPath ? stripExt(currentName) : "";

  const input = document.createElement("input");
  input.type = "text";
  input.className = "doc-title-input";
  input.value = initialVal;
  input.placeholder = t().untitled;

  titleEl.innerHTML = "";
  titleEl.appendChild(input);
  input.focus();
  input.select();

  let done = false;
  const finish = async (commit: boolean) => {
    if (done) return;
    done = true;
    const raw = input.value.trim();
    if (!commit || !raw) {
      updateTitleAndBadge();
      return;
    }
    const ext = appSettings.defaultExtension || ".md";
    const finalName = /\.[A-Za-z0-9]+$/.test(raw) ? raw : `${raw}${ext}`;
    if (state.currentPath) {
      if (finalName === baseName(state.currentPath)) {
        updateTitleAndBadge();
        return;
      }
      try {
        const oldPath = state.currentPath;
        const newPath = await bridge.renameEntry(oldPath, finalName);
        state.currentPath = newPath;
        if (appSettings.keepRecentHistory) {
          appSettings.recentFiles = [
            newPath,
            ...appSettings.recentFiles.filter((p) => p !== oldPath && p !== newPath),
          ].slice(0, 10);
          saveSettings(appSettings);
        }
        await bridge.watchFile(newPath);
        if (state.currentFolder) await refreshFolderTree();
        updateTitleAndBadge();
        showToast(`${finalName}`);
      } catch (err) {
        updateTitleAndBadge();
        showToast(String(err), true);
      }
    } else if (state.currentFolder) {
      try {
        const target = `${state.currentFolder.replace(/\/$/, "")}/${finalName}`;
        await bridge.writeFile(target, state.content);
        state.currentPath = target;
        state.savedContent = state.content;
        localStorage.removeItem(DRAFT_KEY);
        await bridge.watchFile(target);
        await refreshFolderTree();
        updateTitleAndBadge();
        showToast(`${finalName}`);
      } catch (err) {
        updateTitleAndBadge();
        showToast(String(err), true);
      }
    } else {
      const picked = await bridge.saveMarkdownDialog(finalName);
      if (picked) {
        await bridge.writeFile(picked, state.content);
        state.currentPath = picked;
        state.savedContent = state.content;
        localStorage.removeItem(DRAFT_KEY);
        await bridge.watchFile(picked);
        updateTitleAndBadge();
      } else {
        updateTitleAndBadge();
      }
    }
  };

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void finish(true);
    } else if (e.key === "Escape") {
      e.preventDefault();
      void finish(false);
    }
  });
  input.addEventListener("blur", () => void finish(true));
}

function updateTitleAndBadge(): void {
  const name = baseName(state.currentPath);
  const dirty = isDirty();
  void bridge.setWindowTitle(`${dirty ? "● " : ""}${name} — MDnote`);

  const titleEl = document.getElementById("doc-title");
  if (titleEl) {
    titleEl.innerHTML = "";
    titleEl.appendChild(document.createTextNode(name));
    if (dirty) {
      const dot = document.createElement("span");
      dot.className = "dirty-dot";
      dot.textContent = "●";
      titleEl.appendChild(dot);
    }
    titleEl.title = state.currentPath ?? "尚未保存的文档";
  }
}

function updateStatusBar(): void {
  const stats = countWords(state.content);
  const elWords = document.getElementById("stat-words");
  if (elWords) {
    elWords.textContent = `${stats.words} ${t().wordUnit}`;
    elWords.title = `${stats.words} ${t().wordUnit} / ${stats.chars} / ${stats.lines}`;
  }
}

function getActiveCustomTheme(): CustomThemeInfo | null {
  if (!state.theme.startsWith("custom:")) return null;
  return state.customThemes.find((t) => t.id === state.theme) ?? null;
}

function populateThemeSelect(): void {
  const select = document.getElementById("theme-select") as HTMLSelectElement | null;
  if (!select) return;
  select.innerHTML = `
    <optgroup label="内置主题">
      <option value="github">简约白</option>
      <option value="newsprint">暖纸</option>
      <option value="night">暗夜</option>
    </optgroup>
    ${
      state.customThemes.length > 0
        ? `<optgroup label="Typora CSS 主题">
            ${state.customThemes
              .map(
                (t) =>
                  `<option value="${t.id}">${t.name}${t.js_content ? " (+JS)" : ""}</option>`
              )
              .join("")}
          </optgroup>`
        : ""
    }
  `;
  select.value = state.theme;
}

function applyTheme(theme: ThemeId, persist = true): void {
  state.theme = theme;
  if (persist) {
    appSettings.theme = theme;
    saveSettings(appSettings);
  }
  const custom = getActiveCustomTheme();
  document.body.setAttribute("data-theme", custom ? "github" : theme);
  localStorage.setItem("mdnote-theme", theme);

  let styleEl = document.getElementById("mdnote-custom-theme") as HTMLStyleElement | null;
  if (custom?.css_content) {
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "mdnote-custom-theme";
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = custom.css_content;
  } else if (styleEl) {
    styleEl.remove();
  }

  if (custom?.js_content) {
    try {
      const fn = new Function("root", custom.js_content);
      fn(document.getElementById("write") ?? document.body);
    } catch (err) {
      showToast(`主题脚本执行失败: ${String(err)}`, true);
    }
  }

  const select = document.getElementById("theme-select") as HTMLSelectElement | null;
  if (select) select.value = theme;
}

async function loadCustomThemes(): Promise<void> {
  try {
    state.customThemes = await bridge.themesList();
    populateThemeSelect();
    applyTheme(state.theme);
  } catch {
    // ignore outside tauri
  }
}

async function importCustomTheme(): Promise<void> {
  const path = await bridge.openCssDialog();
  if (!path) return;
  try {
    const imported = await bridge.themesImportCss(path);
    await loadCustomThemes();
    applyTheme(imported.id);
    showToast(`已导入主题：${imported.name}`);
  } catch (err) {
    showToast(String(err), true);
  }
}

function applyMode(mode: ViewMode, persist = true): void {
  state.mode = mode;
  if (persist) {
    appSettings.mode = mode === "read" ? "wysiwyg" : mode;
    saveSettings(appSettings);
  }
  document.body.setAttribute("data-mode", mode);
  localStorage.setItem("mdnote-mode", mode);
  if (editor) {
    editor.setWysiwygMode(mode !== "source");
    editor.setReadOnly(mode === "read");
    // Force decoration refresh so active line folds/unfolds immediately
    editor.view.dispatch({ selection: editor.view.state.selection });
  }
  const sourceBtn = document.getElementById("btn-toggle-source");
  sourceBtn?.classList.toggle("active", mode === "source");
  const readBtn = document.getElementById("btn-toggle-read");
  readBtn?.classList.toggle("active", mode === "read");
}

function toggleSidebar(force?: boolean): void {
  state.sidebarOpen = force !== undefined ? force : !state.sidebarOpen;
  const sidebar = document.getElementById("sidebar");
  sidebar?.classList.toggle("hidden", !state.sidebarOpen);
  document.body.classList.toggle("sidebar-collapsed", !state.sidebarOpen);
}

function toggleFocusMode(): void {
  state.focusMode = !state.focusMode;
  document.body.classList.toggle("focus-mode", state.focusMode);
  if (state.focusMode) showToast("已进入专注模式（F8 退出）");
}

function renderPreview(): void {
  const { html, outline } = renderMarkdown(state.content);
  state.outline = outline;
  const container = document.getElementById("write");
  if (container) {
    container.innerHTML = html;
    // Resolve relative local image paths (e.g. assets/image.png) via Tauri asset protocol
    const baseDir = dirName(state.currentPath) ?? state.currentFolder;
    if (baseDir) {
      container.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
        const rawSrc = img.getAttribute("src") ?? "";
        if (
          rawSrc &&
          !/^(https?:|data:|asset:|blob:)/i.test(rawSrc) &&
          !rawSrc.startsWith("/")
        ) {
          img.src = convertFileSrc(`${baseDir}/${rawSrc}`);
        }
      });
    }
  }
  if (state.sidebarTab === "outline") {
    renderSidebarBody();
  }
  updateStatusBar();
}

function scheduleRender(): void {
  if (renderTimer) window.clearTimeout(renderTimer);
  renderTimer = window.setTimeout(renderPreview, 60);
}

function renderFileTree(entries: FileEntry[], depth = 0): HTMLElement {
  const wrapper = document.createElement("div");
  for (const entry of entries) {
    const row = document.createElement("div");
    row.className = "tree-item";
    row.style.paddingLeft = `${8 + depth * 14}px`;
    if (entry.is_dir) {
      row.classList.add("tree-dir-label");
      row.textContent = `▸ ${entry.name}`;
      wrapper.appendChild(row);
      if (entry.children && entry.children.length > 0) {
        wrapper.appendChild(renderFileTree(entry.children, depth + 1));
      }
    } else {
      if (entry.path === state.currentPath) row.classList.add("active");
      row.textContent = entry.name;
      row.title = entry.path;
      row.addEventListener("click", () => void openFileByPath(entry.path));
      wrapper.appendChild(row);
    }
  }
  return wrapper;
}

interface OutlineTreeNode {
  item: OutlineItem;
  children: OutlineTreeNode[];
}

function buildOutlineTree(items: OutlineItem[]): OutlineTreeNode[] {
  const roots: OutlineTreeNode[] = [];
  const stack: OutlineTreeNode[] = [];
  for (const item of items) {
    const node: OutlineTreeNode = { item, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].item.level >= item.level) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  }
  return roots;
}

function jumpToHeading(item: OutlineItem): void {
  editor.scrollToHeadingText(item.text);
}

function renderOutlineNodes(nodes: OutlineTreeNode[]): HTMLUListElement {
  const ul = document.createElement("ul");
  for (const node of nodes) {
    const li = document.createElement("li");
    li.className = "outline-li";
    const isCollapsed = state.collapsedHeadings.has(node.item.id);
    if (isCollapsed) li.classList.add("collapsed");

    const row = document.createElement("div");
    row.className = "outline-node-row";

    const caret = document.createElement("button");
    caret.className = node.children.length > 0 ? "outline-caret" : "outline-caret empty";
    caret.innerHTML = isCollapsed ? icons.right(12) : icons.down(12);
    caret.addEventListener("click", (e) => {
      e.stopPropagation();
      if (state.collapsedHeadings.has(node.item.id)) {
        state.collapsedHeadings.delete(node.item.id);
        li.classList.remove("collapsed");
        caret.innerHTML = icons.down(12);
      } else {
        state.collapsedHeadings.add(node.item.id);
        li.classList.add("collapsed");
        caret.innerHTML = icons.right(12);
      }
    });

    const link = document.createElement("button");
    link.className = "outline-link";
    link.textContent = node.item.text;
    link.title = `H${node.item.level}: ${node.item.text}`;
    link.addEventListener("click", () => jumpToHeading(node.item));

    row.appendChild(caret);
    row.appendChild(link);
    li.appendChild(row);

    if (node.children.length > 0) {
      li.appendChild(renderOutlineNodes(node.children));
    }
    ul.appendChild(li);
  }
  return ul;
}

function renderSidebarBody(): void {
  const header = document.getElementById("sidebar-header");
  const body = document.getElementById("sidebar-body");
  if (!header || !body) return;

  document.querySelectorAll<HTMLButtonElement>("[data-sidebar-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.sidebarTab === state.sidebarTab);
  });

  body.innerHTML = "";
  header.innerHTML = "";

  if (state.sidebarTab === "files") {
    const title = document.createElement("span");
    title.textContent = state.currentFolder ? baseName(state.currentFolder) : t().noFolder;
    const right = document.createElement("div");
    right.style.display = "flex";
    right.style.gap = "2px";

    if (state.currentFolder) {
      const newBtn = document.createElement("button");
      newBtn.className = "btn";
      newBtn.textContent = "+";
      newBtn.title = t().newFile;
      newBtn.addEventListener("click", async () => {
        const name = window.prompt(t().newFile + " (.md):", "note");
        if (!name || !state.currentFolder) return;
        try {
          const created = await bridge.createFile(state.currentFolder, name);
          await refreshFolderTree();
          await openFileByPath(created);
        } catch (err) {
          showToast(String(err), true);
        }
      });
      right.appendChild(newBtn);
    }

    const openBtn = document.createElement("button");
    openBtn.className = "btn";
    openBtn.textContent = t().open;
    openBtn.addEventListener("click", () => void openFolder());
    right.appendChild(openBtn);

    header.appendChild(title);
    header.appendChild(right);

    if (!state.currentFolder) {
      body.innerHTML = `<div class="empty-hint">${t().noFolder}</div>`;
    } else if (state.files.length === 0) {
      body.innerHTML = `<div class="empty-hint">${t().noMdFiles}</div>`;
    } else {
      body.appendChild(renderFileTree(state.files));
    }
    return;
  }

  if (state.sidebarTab === "recent") {
    const title = document.createElement("span");
    title.textContent = appSettings.language === "en" ? `Recent (${appSettings.recentFiles.length})` : `最近打开 (${appSettings.recentFiles.length})`;
    const clearBtn = document.createElement("button");
    clearBtn.className = "btn";
    clearBtn.textContent = appSettings.language === "en" ? "Clear" : "清除";
    clearBtn.addEventListener("click", () => {
      appSettings.recentFiles = [];
      saveSettings(appSettings);
      renderSidebarBody();
    });
    header.appendChild(title);
    if (appSettings.recentFiles.length > 0) header.appendChild(clearBtn);

    if (appSettings.recentFiles.length === 0) {
      body.innerHTML = `<div class="empty-hint">${appSettings.language === "en" ? "No recent files" : "暂无最近打开的文件"}</div>`;
      return;
    }

    for (const filePath of appSettings.recentFiles) {
      const row = document.createElement("div");
      row.className = "recent-item";
      if (filePath === state.currentPath) row.classList.add("active");
      const nameDiv = document.createElement("div");
      nameDiv.className = "recent-name";
      nameDiv.textContent = baseName(filePath);
      const dirDiv = document.createElement("div");
      dirDiv.className = "recent-dir";
      dirDiv.textContent = dirName(filePath) || "";
      row.title = filePath;
      row.appendChild(nameDiv);
      row.appendChild(dirDiv);
      row.addEventListener("click", () => void openFileByPath(filePath));
      body.appendChild(row);
    }
    return;
  }

  if (state.sidebarTab === "outline") {
    const title = document.createElement("span");
    title.textContent = `${t().outlineTitle} (${state.outline.length})`;
    header.appendChild(title);

    if (state.outline.length === 0) {
      body.innerHTML = `<div class="empty-hint">${t().noHeadings}</div>`;
      return;
    }

    const tree = renderOutlineNodes(buildOutlineTree(state.outline));
    tree.className = "outline-tree";
    body.appendChild(tree);
    return;
  }

  // Search tab
  header.innerHTML = `<span>${t().tabSearch}</span>`;
  if (!state.currentFolder) {
    body.innerHTML = `<div class="empty-hint">${t().openFolderToSearch}</div>`;
    return;
  }
  const input = document.createElement("input");
  input.type = "text";
  input.className = "search-box";
  input.placeholder = t().searchPlaceholder;
  const resultBox = document.createElement("div");
  input.addEventListener("keydown", async (e) => {
    if (e.key !== "Enter" || !state.currentFolder) return;
    resultBox.innerHTML = `<div class="empty-hint">${t().searching}</div>`;
    try {
      const matches = await bridge.searchInFolder(state.currentFolder, input.value);
      resultBox.innerHTML = "";
      if (matches.length === 0) {
        resultBox.innerHTML = `<div class="empty-hint">${t().noMatches}</div>`;
        return;
      }
      for (const m of matches) {
        const div = document.createElement("div");
        div.className = "search-result";
        div.innerHTML = `<div class="search-result-file">${m.file_name} : ${m.line}</div><div class="search-result-snippet"></div>`;
        const snip = div.querySelector(".search-result-snippet");
        if (snip) snip.textContent = m.snippet;
        div.addEventListener("click", () => void openFileByPath(m.path));
        resultBox.appendChild(div);
      }
    } catch (err) {
      resultBox.innerHTML = `<div class="empty-hint">${String(err)}</div>`;
    }
  });
  body.appendChild(input);
  body.appendChild(resultBox);
  window.setTimeout(() => input.focus(), 20);
}

async function refreshFolderTree(): Promise<void> {
  if (!state.currentFolder) return;
  try {
    state.files = await bridge.listDir(state.currentFolder);
    if (state.sidebarTab === "files") renderSidebarBody();
  } catch (err) {
    showToast(`读取目录失败: ${String(err)}`, true);
  }
}

async function openFileByPath(path: string): Promise<void> {
  try {
    const info = await bridge.readFile(path);
    state.currentPath = info.path;
    state.content = info.content;
    state.savedContent = info.content;
    if (appSettings.keepRecentHistory) {
      const next = [info.path, ...appSettings.recentFiles.filter((p) => p !== info.path)].slice(0, 10);
      appSettings.recentFiles = next;
      saveSettings(appSettings);
    }
    editor.setValue(info.content);
    renderPreview();
    updateTitleAndBadge();
    const parentDir = dirName(info.path);
    if (parentDir && (!state.currentFolder || !info.path.startsWith(state.currentFolder))) {
      state.currentFolder = parentDir;
      appSettings.lastFolder = parentDir;
      saveSettings(appSettings);
      await refreshFolderTree();
    } else if (state.sidebarTab === "files" || state.sidebarTab === "recent") {
      renderSidebarBody();
    }
    await bridge.watchFile(info.path);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function newDocument(): Promise<void> {
  state.currentPath = null;
  state.content = "";
  state.savedContent = "";
  editor.setValue("");
  renderPreview();
  updateTitleAndBadge();
  await bridge.unwatchFile();
  editor.focus();
}

async function openFile(): Promise<void> {
  const path = await bridge.openMarkdownDialog();
  if (path) await openFileByPath(path);
}

async function openFolder(): Promise<void> {
  const folder = await bridge.openFolderDialog();
  if (!folder) return;
  state.currentFolder = folder;
  appSettings.lastFolder = folder;
  saveSettings(appSettings);
  state.sidebarTab = "files";
  toggleSidebar(true);
  await refreshFolderTree();
}

async function saveFile(forceSaveAs = false): Promise<boolean> {
  let targetPath = forceSaveAs ? null : state.currentPath;
  if (!targetPath) {
    const defaultName = state.currentPath ? baseName(state.currentPath) : "未命名.md";
    targetPath = await bridge.saveMarkdownDialog(defaultName);
    if (!targetPath) return false;
  }
  try {
    await bridge.writeFile(targetPath, state.content);
    state.currentPath = targetPath;
    state.savedContent = state.content;
    localStorage.removeItem(DRAFT_KEY);
    updateTitleAndBadge();
    setSaveStatus("已保存");
    await bridge.watchFile(targetPath);
    if (state.currentFolder) await refreshFolderTree();
    showToast(`已保存 ${baseName(targetPath)}`);
    return true;
  } catch (err) {
    showToast(String(err), true);
    return false;
  }
}

async function refreshToolStatuses(): Promise<void> {
  try {
    const [pandoc, pdfEngine] = await Promise.all([
      bridge.checkPandoc(),
      bridge.checkPdfEngine(),
    ]);
    state.pandocStatus = pandoc;
    state.pdfEngineStatus = pdfEngine;
    updateExportModalStatus();
  } catch {
    // ignore outside tauri
  }
}

function updateExportModalStatus(): void {
  const pMeta = document.getElementById("export-pandoc-meta");
  if (pMeta) {
    pMeta.textContent = state.pandocStatus?.available
      ? `已就绪：${state.pandocStatus.version}`
      : "未检测到 Pandoc，请执行 brew install pandoc";
  }
  const pdfMeta = document.getElementById("export-pdf-meta");
  if (pdfMeta) {
    pdfMeta.textContent = state.pdfEngineStatus?.available
      ? `引擎就绪：${state.pdfEngineStatus.version}`
      : "未检测到 Chrome / Edge / Chromium";
  }
  const refLabel = document.getElementById("export-ref-doc-label");
  if (refLabel) {
    refLabel.textContent = state.referenceDoc ? baseName(state.referenceDoc) : "默认模板";
  }
}

function openExportModal(): void {
  void refreshToolStatuses();
  updateExportModalStatus();
  document.getElementById("export-modal")?.classList.remove("hidden");
}

function closeExportModal(): void {
  document.getElementById("export-modal")?.classList.add("hidden");
}

async function doExportHtml(): Promise<void> {
  const includeToc =
    (document.getElementById("opt-html-toc") as HTMLInputElement | null)?.checked ?? false;
  const stem = stripExt(baseName(state.currentPath));
  const out = await bridge.saveExportDialog(`${stem}.html`, "HTML 文档", "html");
  if (!out) return;
  try {
    const htmlDoc = buildStandaloneHtml({
      title: stem,
      markdown: state.content,
      theme: state.theme,
      includeToc,
      customTheme: getActiveCustomTheme(),
    });
    const res = await bridge.exportHtml(out, htmlDoc);
    closeExportModal();
    showToast(`HTML 导出成功（${formatBytes(res.size_bytes)}）`);
    await bridge.revealInFinder(res.output_path);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function doExportPdf(): Promise<void> {
  const includeToc =
    (document.getElementById("opt-pdf-toc") as HTMLInputElement | null)?.checked ?? false;
  const pageSize =
    (document.getElementById("opt-pdf-size") as HTMLSelectElement | null)?.value || "A4";
  const stem = stripExt(baseName(state.currentPath));
  const out = await bridge.saveExportDialog(`${stem}.pdf`, "PDF 文档", "pdf");
  if (!out) return;
  try {
    showToast("正在生成 PDF…");
    const htmlDoc = buildStandaloneHtml({
      title: stem,
      markdown: state.content,
      theme: state.theme === "night" ? "github" : state.theme,
      includeToc,
      customTheme: getActiveCustomTheme(),
    });
    const res = await bridge.exportPdf(
      out,
      htmlDoc,
      pageSize,
      dirName(state.currentPath) ?? state.currentFolder
    );
    closeExportModal();
    showToast(`PDF 导出成功（${formatBytes(res.size_bytes)}）`);
    await bridge.revealInFinder(res.output_path);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function doExportDocx(): Promise<void> {
  const toc =
    (document.getElementById("opt-docx-toc") as HTMLInputElement | null)?.checked ?? false;
  const numberSections =
    (document.getElementById("opt-docx-num") as HTMLInputElement | null)?.checked ?? false;
  const stem = stripExt(baseName(state.currentPath));
  const out = await bridge.saveExportDialog(`${stem}.docx`, "Word 文档 (.docx)", "docx");
  if (!out) return;
  try {
    showToast("正在通过 Pandoc 导出 Word…");
    const res = await bridge.exportDocxPandoc({
      outputPath: out,
      markdown: state.content,
      sourceDir: dirName(state.currentPath) ?? state.currentFolder,
      toc,
      numberSections,
      referenceDoc: state.referenceDoc,
      pandocPath: state.pandocStatus?.path ?? null,
    });
    closeExportModal();
    showToast(`Word 导出成功（${formatBytes(res.size_bytes)}）`);
    await bridge.revealInFinder(res.output_path);
  } catch (err) {
    showToast(String(err), true);
  }
}

function hideContextMenu(): void {
  document.getElementById("ctx-menu")?.classList.add("hidden");
}

function showContextMenu(x: number, y: number): void {
  const menu = document.getElementById("ctx-menu");
  if (!menu) return;
  menu.classList.remove("hidden");
  const rect = menu.getBoundingClientRect();
  const clampedX = Math.min(x, window.innerWidth - rect.width - 12);
  const clampedY = Math.min(y, window.innerHeight - rect.height - 12);
  menu.style.left = `${Math.max(8, clampedX)}px`;
  menu.style.top = `${Math.max(8, clampedY)}px`;
}

function runCtxAction(action: string): void {
  hideContextMenu();
  switch (action) {
    case "cut":
      document.execCommand("cut");
      break;
    case "copy":
      document.execCommand("copy");
      break;
    case "paste":
      document.execCommand("paste");
      break;
    case "copy-html": {
      const { html } = renderMarkdown(state.content);
      void navigator.clipboard.writeText(html);
      showToast("已复制为 HTML");
      break;
    }
    case "h1":
      editor.prefixLine("# ");
      break;
    case "h2":
      editor.prefixLine("## ");
      break;
    case "h3":
      editor.prefixLine("### ");
      break;
    case "h4":
      editor.prefixLine("#### ");
      break;
    case "h5":
      editor.prefixLine("##### ");
      break;
    case "h6":
      editor.prefixLine("###### ");
      break;
    case "quote":
      editor.prefixLine("> ");
      break;
    case "ol":
      editor.prefixLine("1. ");
      break;
    case "ul":
      editor.prefixLine("- ");
      break;
    case "task":
      editor.prefixLine("- [ ] ");
      break;
    case "para": {
      const line = editor.view.state.doc.lineAt(editor.view.state.selection.main.from);
      const cleaned = line.text.replace(/^(#{1,6}\s+|>\s*|[-*+]\s+(\[[ xX]\]\s+)?|\d+\.\s+)/, "");
      editor.view.dispatch({
        changes: { from: line.from, to: line.to, insert: cleaned },
      });
      break;
    }
    case "bold":
      editor.wrapSelection("**", "**", "加粗");
      break;
    case "italic":
      editor.wrapSelection("*", "*", "斜体");
      break;
    case "strike":
      editor.wrapSelection("~~", "~~", "删除线");
      break;
    case "code":
      editor.wrapSelection("`", "`", "code");
      break;
    case "link":
      editor.wrapSelection("[", "](https://)", "链接文字");
      break;
    case "insert-toc":
      editor.insertBlock("[TOC]");
      break;
    case "insert-table":
      editor.insertBlock("| 列 1 | 列 2 | 列 3 |\n| :--- | :--- | :--- |\n| 内容 | 内容 | 内容 |");
      break;
    case "insert-math":
      editor.insertBlock("$$\nE = mc^2\n$$");
      break;
    case "insert-code":
      editor.insertBlock("```typescript\n\n```");
      break;
    case "insert-hr":
      editor.insertBlock("---");
      break;
    case "insert-image":
      editor.wrapSelection("![", "](path/to/image.png)", "图片说明");
      break;
    case "mode-wysiwyg":
      applyMode("wysiwyg");
      break;
    case "mode-source":
      applyMode("source");
      break;
    case "export-html":
      void doExportHtml();
      break;
    case "export-pdf":
      void doExportPdf();
      break;
    case "export-docx":
      void doExportDocx();
      break;
  }
}

function buildShell(): void {
  const app = document.getElementById("app")!;
  app.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar" id="sidebar">
        <div class="sidebar-drag">
          <button class="btn sidebar-collapse-btn" id="btn-sidebar-collapse" title="收起侧边栏 (⇧⌘L)">${icons.collapse(15)}</button>
        </div>
        <div class="sidebar-tabs">
          <button class="sidebar-tab" data-sidebar-tab="files" title="文件">${icons.file(13)}<span>文件</span></button>
          <button class="sidebar-tab" data-sidebar-tab="recent" title="最近">${icons.recent(13)}<span>最近</span></button>
          <button class="sidebar-tab active" data-sidebar-tab="outline" title="大纲">${icons.outline(13)}<span>大纲</span></button>
          <button class="sidebar-tab" data-sidebar-tab="search" title="搜索">${icons.search(13)}<span>搜索</span></button>
        </div>
        <div class="sidebar-header" id="sidebar-header"></div>
        <div class="sidebar-body" id="sidebar-body"></div>
        <div class="sidebar-foot">
          <button class="btn" id="btn-open-folder-foot" title="打开文件夹">${icons.folder(14)}<span>打开文件夹</span></button>
        </div>
      </aside>

      <div class="main-area">
        <header class="titlebar">
          <div class="titlebar-left"></div>
          <div class="doc-title" id="doc-title">未命名</div>
          <div class="titlebar-right"></div>
        </header>

        <div class="panes" id="canvas-area">
          <section class="editor-pane" id="editor-pane"></section>
          <section class="preview-pane">
            <div class="preview-scroll" id="preview-scroll">
              <article class="preview-article" id="write"></article>
            </div>
          </section>
        </div>

        <footer class="footerbar">
          <div class="footer-group">
            <button class="btn" id="btn-sidebar" title="显示/隐藏侧边栏 (⇧⌘L)">${icons.sidebar(15)}</button>
            <button class="btn" id="btn-toggle-source" title="切换源代码 / 所见即所得 (⌘/)">${icons.code(15)}</button>
            <button class="btn" id="btn-toggle-read" title="阅读模式（只读，点击不进入编辑）">${icons.read(15)}</button>
          </div>
          <div class="footer-group">
            <span id="stat-words">0 词</span>
          </div>
        </footer>
      </div>
    </div>

    <!-- Typora-style macOS frosted glass context menu -->
    <div class="ctx-menu hidden" id="ctx-menu">
      <div class="ctx-item" data-ctx="cut"><span>剪切</span><span class="ctx-shortcut">⌘X</span></div>
      <div class="ctx-item" data-ctx="copy"><span>拷贝</span><span class="ctx-shortcut">⌘C</span></div>
      <div class="ctx-item" data-ctx="paste"><span>粘贴</span><span class="ctx-shortcut">⌘V</span></div>
      <div class="ctx-item" data-ctx="copy-html"><span>复制为 HTML</span></div>
      <div class="ctx-sep"></div>
      <div class="ctx-item has-sub">
        <span>段落</span><span class="ctx-arrow">›</span>
        <div class="ctx-submenu">
          <div class="ctx-item" data-ctx="h1"><span>一级标题</span><span class="ctx-shortcut">⌘1</span></div>
          <div class="ctx-item" data-ctx="h2"><span>二级标题</span><span class="ctx-shortcut">⌘2</span></div>
          <div class="ctx-item" data-ctx="h3"><span>三级标题</span><span class="ctx-shortcut">⌘3</span></div>
          <div class="ctx-item" data-ctx="h4"><span>四级标题</span><span class="ctx-shortcut">⌘4</span></div>
          <div class="ctx-item" data-ctx="h5"><span>五级标题</span><span class="ctx-shortcut">⌘5</span></div>
          <div class="ctx-item" data-ctx="h6"><span>六级标题</span><span class="ctx-shortcut">⌘6</span></div>
          <div class="ctx-sep"></div>
          <div class="ctx-item" data-ctx="quote"><span>引用</span><span class="ctx-shortcut">⌥⌘Q</span></div>
          <div class="ctx-item" data-ctx="ol"><span>有序列表</span><span class="ctx-shortcut">⌥⌘O</span></div>
          <div class="ctx-item" data-ctx="ul"><span>无序列表</span><span class="ctx-shortcut">⌥⌘U</span></div>
          <div class="ctx-item" data-ctx="task"><span>任务列表</span><span class="ctx-shortcut">⌥⌘X</span></div>
          <div class="ctx-sep"></div>
          <div class="ctx-item" data-ctx="para"><span>段落</span><span class="ctx-shortcut">⌘0</span></div>
        </div>
      </div>
      <div class="ctx-item has-sub">
        <span>格式</span><span class="ctx-arrow">›</span>
        <div class="ctx-submenu">
          <div class="ctx-item" data-ctx="bold"><span>加粗</span><span class="ctx-shortcut">⌘B</span></div>
          <div class="ctx-item" data-ctx="italic"><span>斜体</span><span class="ctx-shortcut">⌘I</span></div>
          <div class="ctx-item" data-ctx="strike"><span>删除线</span></div>
          <div class="ctx-item" data-ctx="code"><span>行内代码</span></div>
          <div class="ctx-item" data-ctx="link"><span>超链接</span><span class="ctx-shortcut">⌘K</span></div>
        </div>
      </div>
      <div class="ctx-item has-sub">
        <span>插入</span><span class="ctx-arrow">›</span>
        <div class="ctx-submenu">
          <div class="ctx-item" data-ctx="insert-toc"><span>目录 [TOC]</span></div>
          <div class="ctx-item" data-ctx="insert-table"><span>表格</span></div>
          <div class="ctx-item" data-ctx="insert-math"><span>数学公式块</span></div>
          <div class="ctx-item" data-ctx="insert-code"><span>代码块</span></div>
          <div class="ctx-item" data-ctx="insert-image"><span>图片</span></div>
          <div class="ctx-item" data-ctx="insert-hr"><span>水平分割线</span></div>
        </div>
      </div>
      <div class="ctx-sep"></div>
      <div class="ctx-item has-sub">
        <span>显示模式</span><span class="ctx-arrow">›</span>
        <div class="ctx-submenu">
          <div class="ctx-item" data-ctx="mode-wysiwyg"><span>所见即所得</span></div>
          <div class="ctx-item" data-ctx="mode-source"><span>源代码模式</span><span class="ctx-shortcut">⌘/</span></div>
        </div>
      </div>
      <div class="ctx-item has-sub">
        <span>导出</span><span class="ctx-arrow">›</span>
        <div class="ctx-submenu">
          <div class="ctx-item" data-ctx="export-html"><span>导出 HTML…</span></div>
          <div class="ctx-item" data-ctx="export-pdf"><span>导出 PDF…</span></div>
          <div class="ctx-item" data-ctx="export-docx"><span>Pandoc 导出 Word (.docx)…</span></div>
        </div>
      </div>
    </div>

    <div class="modal-backdrop hidden" id="export-modal">
      <div class="modal">
        <div class="modal-header">
          <span>导出文档</span>
          <button class="btn" id="btn-export-close">${icons.close(14)}</button>
        </div>
        <div class="modal-body">
          <div class="export-card">
            <div class="export-card-head">
              <div>
                <div class="export-card-title">导出为 HTML</div>
                <div class="export-card-meta">独立单文件，内嵌主题 CSS、KaTeX 公式与代码高亮</div>
              </div>
              <button class="btn btn-primary" id="btn-do-html">导出 HTML</button>
            </div>
            <div class="export-options">
              <label><input type="checkbox" id="opt-html-toc" checked /> 包含分级目录 (TOC)</label>
            </div>
          </div>

          <div class="export-card">
            <div class="export-card-head">
              <div>
                <div class="export-card-title">导出为 PDF</div>
                <div class="export-card-meta" id="export-pdf-meta">检测中…</div>
              </div>
              <button class="btn btn-primary" id="btn-do-pdf">导出 PDF</button>
            </div>
            <div class="export-options">
              <label><input type="checkbox" id="opt-pdf-toc" /> 包含目录</label>
              <label>纸张:
                <select class="theme-select" id="opt-pdf-size">
                  <option value="A4">A4</option>
                  <option value="Letter">Letter</option>
                </select>
              </label>
            </div>
          </div>

          <div class="export-card">
            <div class="export-card-head">
              <div>
                <div class="export-card-title">通过 Pandoc 导出 Word (.docx)</div>
                <div class="export-card-meta" id="export-pandoc-meta">检测中…</div>
              </div>
              <button class="btn btn-primary" id="btn-do-docx">导出 Word</button>
            </div>
            <div class="export-options">
              <label><input type="checkbox" id="opt-docx-toc" checked /> 自动生成目录</label>
              <label><input type="checkbox" id="opt-docx-num" /> 章节编号</label>
              <button class="btn btn-outline" id="btn-pick-ref-doc">模板：<span id="export-ref-doc-label">默认模板</span></button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="toast" id="toast"></div>

    <!-- Unsaved changes confirmation dialog on window close -->
    <div class="modal-backdrop hidden" id="close-confirm-modal">
      <div class="modal" style="width:400px">
        <div class="modal-header">
          <span id="close-confirm-title">是否保存更改？</span>
        </div>
        <div class="modal-body" style="gap:16px">
          <div class="prefs-hint" id="close-confirm-desc" style="font-size:12.5px;margin:0;color:var(--text)">
            当前文档有尚未保存的内容，关闭前是否保存？
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px">
            <button class="btn btn-outline" id="btn-close-discard">不保存</button>
            <button class="btn btn-outline" id="btn-close-cancel">取消</button>
            <button class="btn btn-primary" id="btn-close-save">保存</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Preferences Modal (macOS style matching user reference) -->
    <div class="modal-backdrop hidden" id="prefs-modal">
      <div class="prefs-modal">
        <div class="prefs-sidebar">
          <input type="text" class="prefs-search" id="prefs-search" placeholder="查找…" />
          <button class="prefs-nav-btn active" data-prefs-tab="file">${icons.file(15)}<span>文件</span></button>
          <button class="prefs-nav-btn" data-prefs-tab="editor">${icons.edit(15)}<span>编辑器</span></button>
          <button class="prefs-nav-btn" data-prefs-tab="image">${icons.image(15)}<span>图像</span></button>
          <button class="prefs-nav-btn" data-prefs-tab="markdown">${icons.markdown(15)}<span>Markdown</span></button>
          <button class="prefs-nav-btn" data-prefs-tab="export">${icons.exportDoc(15)}<span>导出</span></button>
          <button class="prefs-nav-btn" data-prefs-tab="appearance">${icons.theme(15)}<span>外观</span></button>
          <button class="prefs-nav-btn" data-prefs-tab="general">${icons.settings(15)}<span>通用</span></button>
        </div>
        <div class="prefs-main">
          <div class="prefs-header">
            <span id="prefs-title">文件</span>
            <button class="btn" id="btn-prefs-close">${icons.close(14)}</button>
          </div>
          <div class="prefs-body" id="prefs-body"></div>
        </div>
      </div>
    </div>
  `;
}

function renderPrefsTitle(): string {
  const m = t();
  const map: Record<PrefsTab, string> = {
    file: m.prefsFile,
    editor: m.prefsEditor,
    image: m.prefsImage,
    markdown: m.prefsMarkdown,
    export: m.prefsExport,
    appearance: m.prefsAppearance,
    general: m.prefsGeneral,
  };
  return map[activePrefsTab];
}

function renderPrefsBody(): void {
  const titleEl = document.getElementById("prefs-title");
  const body = document.getElementById("prefs-body");
  if (!body) return;
  if (titleEl) titleEl.textContent = renderPrefsTitle();

  document.querySelectorAll<HTMLButtonElement>("[data-prefs-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.prefsTab === activePrefsTab);
  });

  if (activePrefsTab === "file") {
    body.innerHTML = `
      <div>
        <div class="prefs-section-title">启动选项</div>
        <select class="prefs-select" id="p-startup">
          <option value="restore" ${appSettings.startupBehavior === "restore" ? "selected" : ""}>恢复上次草稿</option>
          <option value="new" ${appSettings.startupBehavior === "new" ? "selected" : ""}>打开新文件</option>
          <option value="welcome" ${appSettings.startupBehavior === "welcome" ? "selected" : ""}>打开示例文档</option>
        </select>
      </div>
      <div>
        <div class="prefs-section-title">大纲</div>
        <div class="prefs-row">
          <label><input type="checkbox" id="p-outline-collapse" ${appSettings.outlineCollapsible ? "checked" : ""} /> 允许折叠和展开侧边栏的大纲视图</label>
        </div>
      </div>
      <div>
        <div class="prefs-section-title">默认文件类型 / 扩展名</div>
        <select class="prefs-select" id="p-ext">
          <option value=".md" ${appSettings.defaultExtension === ".md" ? "selected" : ""}>Markdown (.md)</option>
          <option value=".markdown" ${appSettings.defaultExtension === ".markdown" ? "selected" : ""}>Markdown (.markdown)</option>
          <option value=".txt" ${appSettings.defaultExtension === ".txt" ? "selected" : ""}>纯文本 (.txt)</option>
        </select>
      </div>
      <div>
        <div class="prefs-section-title">保存 & 恢复（Live Save）</div>
        <div class="prefs-row">
          <label><input type="checkbox" id="p-livesave" ${appSettings.liveSaveEnabled ? "checked" : ""} /> 编辑时静默自动保存</label>
        </div>
        <div class="prefs-row">
          <span>自动保存延迟 (ms)</span>
          <input type="number" class="prefs-input" id="p-livesave-ms" min="200" max="5000" step="100" value="${appSettings.liveSaveDelayMs}" style="width:96px" />
        </div>
      </div>
      <div>
        <div class="prefs-section-title">最近使用的目录</div>
        <div class="prefs-row">
          <label><input type="checkbox" id="p-recent" ${appSettings.keepRecentHistory ? "checked" : ""} /> 记录历史文件和文件夹</label>
          <button class="btn btn-outline" id="p-clear-draft">清除草稿缓存</button>
        </div>
      </div>
    `;
    body.querySelector("#p-startup")?.addEventListener("change", (e) => {
      appSettings.startupBehavior = (e.target as HTMLSelectElement).value as AppSettings["startupBehavior"];
      saveSettings(appSettings);
    });
    body.querySelector("#p-outline-collapse")?.addEventListener("change", (e) => {
      appSettings.outlineCollapsible = (e.target as HTMLInputElement).checked;
      saveSettings(appSettings);
      renderSidebarBody();
    });
    body.querySelector("#p-ext")?.addEventListener("change", (e) => {
      appSettings.defaultExtension = (e.target as HTMLSelectElement).value;
      saveSettings(appSettings);
    });
    body.querySelector("#p-livesave")?.addEventListener("change", (e) => {
      appSettings.liveSaveEnabled = (e.target as HTMLInputElement).checked;
      saveSettings(appSettings);
    });
    body.querySelector("#p-livesave-ms")?.addEventListener("change", (e) => {
      appSettings.liveSaveDelayMs = Number((e.target as HTMLInputElement).value) || 600;
      saveSettings(appSettings);
    });
    body.querySelector("#p-recent")?.addEventListener("change", (e) => {
      appSettings.keepRecentHistory = (e.target as HTMLInputElement).checked;
      saveSettings(appSettings);
    });
    body.querySelector("#p-clear-draft")?.addEventListener("click", () => {
      localStorage.removeItem(DRAFT_KEY);
      showToast("已清除本地草稿缓存");
    });
    return;
  }

  if (activePrefsTab === "editor") {
    body.innerHTML = `
      <div>
        <div class="prefs-section-title">排版</div>
        <div class="prefs-row">
          <span>正文字号 (px)</span>
          <input type="number" class="prefs-input" id="p-fontsize" min="12" max="26" value="${appSettings.fontSize}" style="width:86px" />
        </div>
        <div class="prefs-row">
          <span>行高倍数</span>
          <input type="number" class="prefs-input" id="p-lineheight" min="1.2" max="2.4" step="0.05" value="${appSettings.lineHeight}" style="width:86px" />
        </div>
        <div class="prefs-row">
          <span>写作区最大宽度 (px)</span>
          <input type="number" class="prefs-input" id="p-maxwidth" min="600" max="1400" step="20" value="${appSettings.contentMaxWidth}" style="width:86px" />
        </div>
      </div>
      <div>
        <div class="prefs-section-title">模式</div>
        <div class="prefs-row">
          <label><input type="checkbox" id="p-focus-default" ${appSettings.focusModeDefault ? "checked" : ""} /> 启动时默认开启专注模式</label>
        </div>
      </div>
    `;
    const sync = () => { saveSettings(appSettings); applySettingsToUI(); };
    body.querySelector("#p-fontsize")?.addEventListener("input", (e) => {
      appSettings.fontSize = Math.max(12, Math.min(26, Number((e.target as HTMLInputElement).value) || 16));
      sync();
    });
    body.querySelector("#p-lineheight")?.addEventListener("input", (e) => {
      appSettings.lineHeight = Math.max(1.2, Math.min(2.4, Number((e.target as HTMLInputElement).value) || 1.75));
      sync();
    });
    body.querySelector("#p-maxwidth")?.addEventListener("input", (e) => {
      appSettings.contentMaxWidth = Math.max(600, Math.min(1400, Number((e.target as HTMLInputElement).value) || 840));
      sync();
    });
    body.querySelector("#p-focus-default")?.addEventListener("change", (e) => {
      appSettings.focusModeDefault = (e.target as HTMLInputElement).checked;
      saveSettings(appSettings);
    });
    return;
  }

  if (activePrefsTab === "image") {
    body.innerHTML = `
      <div>
        <div class="prefs-section-title">插入图片时</div>
        <div class="prefs-row">
          <label><input type="checkbox" id="p-paste-assets" ${appSettings.pasteImageToAssets ? "checked" : ""} /> 粘贴图片时自动保存到根目录下的子文件夹</label>
        </div>
        <div class="prefs-row">
          <span>图片目录名称</span>
          <input type="text" class="prefs-input" id="p-assets-dir" value="${appSettings.imageAssetsDir}" style="width:160px" />
        </div>
        <div class="prefs-hint">默认保存到当前文档根目录的 <code>assets/</code> 文件夹，并使用相对路径引用。</div>
      </div>
    `;
    body.querySelector("#p-paste-assets")?.addEventListener("change", (e) => {
      appSettings.pasteImageToAssets = (e.target as HTMLInputElement).checked;
      saveSettings(appSettings);
    });
    body.querySelector("#p-assets-dir")?.addEventListener("change", (e) => {
      appSettings.imageAssetsDir = (e.target as HTMLInputElement).value.trim() || "assets";
      saveSettings(appSettings);
    });
    return;
  }

  if (activePrefsTab === "markdown") {
    body.innerHTML = `
      <div>
        <div class="prefs-section-title">Markdown 扩展语法</div>
        <div class="prefs-row"><label><input type="checkbox" id="p-math" ${appSettings.enableMath ? "checked" : ""} /> 启用 KaTeX 数学公式（$...$ / $$...$$）</label></div>
        <div class="prefs-row"><label><input type="checkbox" id="p-toc" ${appSettings.enableToc ? "checked" : ""} /> 启用文档内 [TOC] 目录渲染</label></div>
        <div class="prefs-row"><label><input type="checkbox" id="p-table" ${appSettings.enableTables ? "checked" : ""} /> 启用 GFM 表格实时渲染</label></div>
      </div>
    `;
    body.querySelector("#p-math")?.addEventListener("change", (e) => {
      appSettings.enableMath = (e.target as HTMLInputElement).checked;
      saveSettings(appSettings);
    });
    body.querySelector("#p-toc")?.addEventListener("change", (e) => {
      appSettings.enableToc = (e.target as HTMLInputElement).checked;
      saveSettings(appSettings);
    });
    body.querySelector("#p-table")?.addEventListener("change", (e) => {
      appSettings.enableTables = (e.target as HTMLInputElement).checked;
      saveSettings(appSettings);
    });
    return;
  }

  if (activePrefsTab === "export") {
    body.innerHTML = `
      <div>
        <div class="prefs-section-title">HTML / PDF 默认导出选项</div>
        <div class="prefs-row"><label><input type="checkbox" id="p-exp-html-toc" ${appSettings.exportHtmlToc ? "checked" : ""} /> HTML 默认包含分级目录</label></div>
        <div class="prefs-row"><label><input type="checkbox" id="p-exp-pdf-toc" ${appSettings.exportPdfToc ? "checked" : ""} /> PDF 默认包含分级目录</label></div>
        <div class="prefs-row">
          <span>PDF 默认纸张</span>
          <select class="prefs-select" id="p-exp-pdf-size">
            <option value="A4" ${appSettings.exportPdfSize === "A4" ? "selected" : ""}>A4</option>
            <option value="Letter" ${appSettings.exportPdfSize === "Letter" ? "selected" : ""}>Letter</option>
          </select>
        </div>
      </div>
      <div>
        <div class="prefs-section-title">Word (.docx) / Pandoc</div>
        <div class="prefs-row"><label><input type="checkbox" id="p-exp-docx-toc" ${appSettings.exportDocxToc ? "checked" : ""} /> Word 默认自动生成目录</label></div>
        <div class="prefs-row"><label><input type="checkbox" id="p-exp-docx-num" ${appSettings.exportDocxNumberSections ? "checked" : ""} /> Word 默认章节自动编号</label></div>
        <div class="prefs-row">
          <span>自定义 Pandoc 路径</span>
          <input type="text" class="prefs-input" id="p-pandoc-path" placeholder="留空自动检测" value="${appSettings.pandocCustomPath}" style="width:220px" />
        </div>
      </div>
    `;
    body.querySelector("#p-exp-html-toc")?.addEventListener("change", (e) => {
      appSettings.exportHtmlToc = (e.target as HTMLInputElement).checked;
      saveSettings(appSettings);
    });
    body.querySelector("#p-exp-pdf-toc")?.addEventListener("change", (e) => {
      appSettings.exportPdfToc = (e.target as HTMLInputElement).checked;
      saveSettings(appSettings);
    });
    body.querySelector("#p-exp-pdf-size")?.addEventListener("change", (e) => {
      appSettings.exportPdfSize = (e.target as HTMLSelectElement).value as "A4" | "Letter";
      saveSettings(appSettings);
    });
    body.querySelector("#p-exp-docx-toc")?.addEventListener("change", (e) => {
      appSettings.exportDocxToc = (e.target as HTMLInputElement).checked;
      saveSettings(appSettings);
    });
    body.querySelector("#p-exp-docx-num")?.addEventListener("change", (e) => {
      appSettings.exportDocxNumberSections = (e.target as HTMLInputElement).checked;
      saveSettings(appSettings);
    });
    body.querySelector("#p-pandoc-path")?.addEventListener("change", (e) => {
      appSettings.pandocCustomPath = (e.target as HTMLInputElement).value.trim();
      saveSettings(appSettings);
    });
    return;
  }

  if (activePrefsTab === "appearance") {
    body.innerHTML = `
      <div>
        <div class="prefs-section-title">主题管理</div>
        <div class="prefs-row">
          <span>当前主题：<strong>${state.theme}</strong></span>
          <div style="display:flex;gap:8px">
            <button class="btn btn-outline" id="p-import-theme">导入主题…</button>
            <button class="btn btn-outline" id="p-open-themes">打开主题文件夹</button>
          </div>
        </div>
        <div class="prefs-hint">支持导入标准 CSS 主题文件，以及可选同名 JS 脚本。</div>
      </div>
    `;
    body.querySelector("#p-import-theme")?.addEventListener("click", () => void importCustomTheme());
    body.querySelector("#p-open-themes")?.addEventListener("click", () => void bridge.themesOpenDir());
    return;
  }

  // General
  const m = t();
  const cfgPath = getCachedSettingsPath() || "~/Library/Application Support/mdnote/settings.json";
  body.innerHTML = `
    <div>
      <div class="prefs-section-title">${m.prefsLanguage}</div>
      <select class="prefs-select" id="p-language">
        <option value="zh-CN" ${appSettings.language === "zh-CN" ? "selected" : ""}>简体中文</option>
        <option value="zh-TW" ${appSettings.language === "zh-TW" ? "selected" : ""}>繁體中文</option>
        <option value="en" ${appSettings.language === "en" ? "selected" : ""}>English</option>
      </select>
    </div>
    <div>
      <div class="prefs-section-title">${m.prefsAbout}</div>
      <div class="prefs-hint">${m.prefsVersion}</div>
    </div>
    <div>
      <div class="prefs-section-title">${m.prefsConfigFile}</div>
      <div class="prefs-row">
        <div class="prefs-hint" style="word-break:break-all;margin:0">${m.prefsConfigHint}<a href="#" id="p-open-cfg-link" style="color:var(--accent);text-decoration:none"><code>${cfgPath}</code></a></div>
        <button class="btn btn-outline" id="p-open-cfg-btn">${icons.folder(13)}<span>${m.open}</span></button>
      </div>
    </div>
    <div>
      <div class="prefs-section-title">${m.prefsReset}</div>
      <button class="btn btn-outline" id="p-reset-all">${m.prefsResetBtn}</button>
    </div>
  `;
  const revealCfg = () => void bridge.revealInFinder(cfgPath);
  body.querySelector("#p-open-cfg-link")?.addEventListener("click", (e) => {
    e.preventDefault();
    revealCfg();
  });
  body.querySelector("#p-open-cfg-btn")?.addEventListener("click", revealCfg);
  body.querySelector("#p-language")?.addEventListener("change", (e) => {
    const lang = (e.target as HTMLSelectElement).value as Locale;
    appSettings.language = lang;
    setLocale(lang);
    saveSettings(appSettings);
    applyI18nToShell();
    renderPrefsBody();
  });
  body.querySelector("#p-reset-all")?.addEventListener("click", () => {
    appSettings = resetSettings();
    setLocale(appSettings.language);
    applySettingsToUI();
    applyI18nToShell();
    renderPrefsBody();
    showToast(t().prefsResetDone);
  });
}

function openPrefsModal(tab: PrefsTab = activePrefsTab): void {
  activePrefsTab = tab;
  renderPrefsBody();
  document.getElementById("prefs-modal")?.classList.remove("hidden");
}

function closePrefsModal(): void {
  document.getElementById("prefs-modal")?.classList.add("hidden");
}

function bindEvents(): void {
  document.getElementById("btn-prefs-close")?.addEventListener("click", () => closePrefsModal());
  document.getElementById("prefs-modal")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closePrefsModal();
  });
  document.querySelectorAll<HTMLButtonElement>("[data-prefs-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activePrefsTab = btn.dataset.prefsTab as PrefsTab;
      renderPrefsBody();
    });
  });

  document.getElementById("doc-title")?.addEventListener("dblclick", () => startInlineRename());
  document.getElementById("btn-sidebar")?.addEventListener("click", () => toggleSidebar());
  document.getElementById("btn-sidebar-collapse")?.addEventListener("click", () => toggleSidebar(false));
  document.getElementById("btn-open-folder-foot")?.addEventListener("click", () => void openFolder());
  document.getElementById("btn-export")?.addEventListener("click", () => openExportModal());
  document.getElementById("btn-export-close")?.addEventListener("click", () => closeExportModal());

  document.getElementById("btn-toggle-source")?.addEventListener("click", () => {
    applyMode(state.mode === "source" ? "wysiwyg" : "source");
  });
  document.getElementById("btn-toggle-read")?.addEventListener("click", () => {
    applyMode(state.mode === "read" ? "wysiwyg" : "read");
  });

  document.getElementById("export-modal")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closeExportModal();
  });

  document.getElementById("btn-do-html")?.addEventListener("click", () => void doExportHtml());
  document.getElementById("btn-do-pdf")?.addEventListener("click", () => void doExportPdf());
  document.getElementById("btn-do-docx")?.addEventListener("click", () => void doExportDocx());
  document.getElementById("btn-pick-ref-doc")?.addEventListener("click", async () => {
    state.referenceDoc = await bridge.openDocxTemplateDialog();
    updateExportModalStatus();
  });

  document.getElementById("theme-select")?.addEventListener("change", (e) => {
    applyTheme((e.target as HTMLSelectElement).value as ThemeId);
  });

  document.querySelectorAll<HTMLButtonElement>("[data-sidebar-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.sidebarTab = btn.dataset.sidebarTab as SidebarTab;
      renderSidebarBody();
    });
  });

  // Paste image -> auto-create assets/ folder in current root dir & insert ![image](assets/...)
  document.getElementById("canvas-area")?.addEventListener(
    "paste",
    async (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      let imageFile: File | null = null;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          imageFile = item.getAsFile();
          break;
        }
      }
      if (!imageFile) return;
      e.preventDefault();
      e.stopPropagation();

      let rootDir = dirName(state.currentPath) ?? state.currentFolder;
      if (!rootDir) {
        const saved = await saveFile(true);
        if (!saved) {
          showToast("请先保存文档或打开文件夹，以确定 assets 图片目录", true);
          return;
        }
        rootDir = dirName(state.currentPath);
      }
      if (!rootDir) return;

      try {
        const ext = (imageFile.type.split("/")[1] || "png").replace("jpeg", "jpg");
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, "0");
        const fileName = `image-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(
          now.getDate()
        )}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.${ext}`;
        const buf = await imageFile.arrayBuffer();
        const bytes = Array.from(new Uint8Array(buf));
        const saved = await bridge.saveImageToAssets(rootDir, fileName, bytes);
        editor.insertBlock(`![${saved.file_name}](${saved.rel_path})`);
        showToast(`图片已保存到 ${saved.rel_path}`);
      } catch (err) {
        showToast(`保存图片失败: ${String(err)}`, true);
      }
    },
    true
  );

  // Right-click context menu on editor/preview canvas
  document.getElementById("canvas-area")?.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY);
  });

  document.getElementById("ctx-menu")?.addEventListener("click", (e) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>("[data-ctx]");
    if (item?.dataset.ctx) {
      runCtxAction(item.dataset.ctx);
    }
  });

  window.addEventListener("click", (e) => {
    if (!(e.target as HTMLElement).closest("#ctx-menu")) {
      hideContextMenu();
    }
  });

  // Preview sync scroll not needed (single-pane WYSIWYG / Source)

  // Keyboard shortcuts matching Typora
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeDiagramLightbox();
      hideContextMenu();
      closeExportModal();
      closePrefsModal();
      return;
    }
    if (e.key === "F8") {
      e.preventDefault();
      toggleFocusMode();
      return;
    }
    const mod = e.metaKey || e.ctrlKey;
    if (!mod) return;
    const key = e.key.toLowerCase();

    if (e.ctrlKey && e.metaKey && key === "1") {
      e.preventDefault();
      state.sidebarTab = "outline";
      toggleSidebar(true);
      renderSidebarBody();
      return;
    }
    if (e.ctrlKey && e.metaKey && key === "3") {
      e.preventDefault();
      state.sidebarTab = "files";
      toggleSidebar(true);
      renderSidebarBody();
      return;
    }
    if (e.shiftKey && key === "l") {
      e.preventDefault();
      toggleSidebar();
      return;
    }
    if (e.shiftKey && key === "f") {
      e.preventDefault();
      state.sidebarTab = "search";
      toggleSidebar(true);
      renderSidebarBody();
      return;
    }
    if (e.altKey) {
      if (key === "q") { e.preventDefault(); runCtxAction("quote"); return; }
      if (key === "o") { e.preventDefault(); runCtxAction("ol"); return; }
      if (key === "u") { e.preventDefault(); runCtxAction("ul"); return; }
      if (key === "x") { e.preventDefault(); runCtxAction("task"); return; }
    }
    if (key === "=" || key === "+") {
      e.preventDefault();
      adjustFontSize(1);
      return;
    }
    if (key === "-" || key === "_") {
      e.preventDefault();
      adjustFontSize(-1);
      return;
    }
    if (e.shiftKey && key === "0") {
      e.preventDefault();
      resetFontSize();
      return;
    }
    if (["1", "2", "3", "4", "5", "6"].includes(key)) {
      e.preventDefault();
      runCtxAction(`h${key}`);
      return;
    }
    if (key === "0") { e.preventDefault(); runCtxAction("para"); return; }
    if (key === ",") { e.preventDefault(); openPrefsModal(); return; }
    if (key === "n") { e.preventDefault(); void newDocument(); }
    else if (key === "o" && e.shiftKey) { e.preventDefault(); void openFolder(); }
    else if (key === "o") { e.preventDefault(); void openFile(); }
    else if (key === "s" && e.shiftKey) { e.preventDefault(); void saveFile(true); }
    else if (key === "s") { e.preventDefault(); void saveFile(false); }
    else if (key === "e") { e.preventDefault(); openExportModal(); }
    else if (key === "\\") { e.preventDefault(); toggleSidebar(); }
    else if (key === "/") {
      e.preventDefault();
      applyMode(state.mode === "source" ? "wysiwyg" : "source");
    }
    else if (key === "b") { e.preventDefault(); runCtxAction("bold"); }
    else if (key === "i") { e.preventDefault(); runCtxAction("italic"); }
    else if (key === "k") { e.preventDefault(); runCtxAction("link"); }
  });

  // Tauri native events
  void bridge.onMenuAction((actionId) => {
    if (actionId.startsWith("menu-recent:")) {
      void openFileByPath(actionId.slice("menu-recent:".length));
      return;
    }
    if (actionId === "menu-recent-clear") {
      appSettings.recentFiles = [];
      saveSettings(appSettings);
      showToast("已清除最近打开记录");
      return;
    }
    if (actionId.startsWith("menu-theme:")) {
      applyTheme(actionId.slice("menu-theme:".length));
      return;
    }
    switch (actionId) {
      case "menu-preferences": openPrefsModal(); break;
      case "menu-new": void newDocument(); break;
      case "menu-open": void openFile(); break;
      case "menu-open-folder": void openFolder(); break;
      case "menu-save": void saveFile(false); break;
      case "menu-save-as": void saveFile(true); break;
      case "menu-export-html": void doExportHtml(); break;
      case "menu-export-pdf": void doExportPdf(); break;
      case "menu-export-docx": void doExportDocx(); break;
      case "menu-export-modal": openExportModal(); break;
      case "menu-import-theme": void importCustomTheme(); break;
      case "menu-open-themes-dir": void bridge.themesOpenDir(); break;
      case "menu-toggle-sidebar": toggleSidebar(); break;
      case "menu-sidebar-outline":
        state.sidebarTab = "outline";
        toggleSidebar(true);
        renderSidebarBody();
        break;
      case "menu-sidebar-files":
        state.sidebarTab = "files";
        toggleSidebar(true);
        renderSidebarBody();
        break;
      case "menu-sidebar-search":
        state.sidebarTab = "search";
        toggleSidebar(true);
        renderSidebarBody();
        break;
      case "menu-mode-wysiwyg": applyMode("wysiwyg"); break;
      case "menu-mode-source": applyMode("source"); break;
      case "menu-mode-read": applyMode(state.mode === "read" ? "wysiwyg" : "read"); break;
      case "menu-zoom-in": adjustFontSize(1); break;
      case "menu-zoom-out": adjustFontSize(-1); break;
      case "menu-zoom-reset": resetFontSize(); break;
      case "menu-toggle-focus": toggleFocusMode(); break;
    }
  });

  let allowImmediateClose = false;
  const hideCloseConfirm = () => {
    document.getElementById("close-confirm-modal")?.classList.add("hidden");
  };
  const showCloseConfirm = () => {
    const lang = appSettings.language;
    const titleEl = document.getElementById("close-confirm-title");
    const descEl = document.getElementById("close-confirm-desc");
    const discardBtn = document.getElementById("btn-close-discard");
    const cancelBtn = document.getElementById("btn-close-cancel");
    const saveBtn = document.getElementById("btn-close-save");
    if (lang === "en") {
      if (titleEl) titleEl.textContent = "Save changes?";
      if (descEl) descEl.textContent = "Your document has unsaved changes. Save before closing?";
      if (discardBtn) discardBtn.textContent = "Don't Save";
      if (cancelBtn) cancelBtn.textContent = "Cancel";
      if (saveBtn) saveBtn.textContent = "Save";
    } else if (lang === "zh-TW") {
      if (titleEl) titleEl.textContent = "是否儲存變更？";
      if (descEl) descEl.textContent = "目前文件有尚未儲存的內容，關閉前是否儲存？";
      if (discardBtn) discardBtn.textContent = "不儲存";
      if (cancelBtn) cancelBtn.textContent = "取消";
      if (saveBtn) saveBtn.textContent = "儲存";
    } else {
      if (titleEl) titleEl.textContent = "是否保存更改？";
      if (descEl) descEl.textContent = "当前文档有尚未保存的内容，关闭前是否保存？";
      if (discardBtn) discardBtn.textContent = "不保存";
      if (cancelBtn) cancelBtn.textContent = "取消";
      if (saveBtn) saveBtn.textContent = "保存";
    }
    document.getElementById("close-confirm-modal")?.classList.remove("hidden");
  };

  document.getElementById("btn-close-cancel")?.addEventListener("click", hideCloseConfirm);
  document.getElementById("btn-close-discard")?.addEventListener("click", () => {
    allowImmediateClose = true;
    hideCloseConfirm();
    void bridge.destroyWindow();
  });
  document.getElementById("btn-close-save")?.addEventListener("click", async () => {
    const ok = await saveFile(false);
    if (ok) {
      allowImmediateClose = true;
      hideCloseConfirm();
      void bridge.destroyWindow();
    }
  });

  void bridge.onCloseRequested((prevent) => {
    if (allowImmediateClose) return;
    const hasUnsavedInput =
      isDirty() && (Boolean(state.currentPath) || state.content.trim().length > 0);
    if (hasUnsavedInput) {
      prevent();
      showCloseConfirm();
    }
  });

  void bridge.onOpenFilePath((filePath) => {
    void openFileByPath(filePath);
  });

  void bridge.onFileDrop((paths) => {
    const mdPath = paths.find((p) => /\.(md|markdown|mmd|mdown|mkd|txt|rmd|qmd|mdx)$/i.test(p));
    if (mdPath) void openFileByPath(mdPath);
  });

  void bridge.onFileChanged((changedPath) => {
    if (changedPath === state.currentPath && !isDirty()) {
      void bridge.readFile(changedPath).then((info) => {
        state.content = info.content;
        state.savedContent = info.content;
        editor.setValue(info.content);
        renderPreview();
        updateTitleAndBadge();
        showToast("文件在外部已更新，已重新加载");
      });
    }
  });
}

function init(): void {
  // Always boot blank first; never let stale localStorage overwrite disk settings.json
  state.content = "";
  state.savedContent = "";

  buildShell();
  setLocale(appSettings.language);
  applySettingsToUI();
  applyI18nToShell();
  applyTheme(state.theme, false);
  applyMode(state.mode, false);
  if (appSettings.focusModeDefault) {
    document.body.classList.add("focus-mode");
    state.focusMode = true;
  }

  const editorPane = document.getElementById("editor-pane")!;

  editor = new MarkdownEditor(
    editorPane,
    state.content,
    (doc) => {
      state.content = doc;
      updateTitleAndBadge();
      scheduleRender();
      scheduleLiveSave();
    },
    () => {},
    state.mode === "wysiwyg"
  );

  bindEvents();
  renderPreview();
  renderSidebarBody();
  updateTitleAndBadge();
  void refreshToolStatuses();
  void loadCustomThemes();
  void loadSettingsFromDisk().then((disk) => {
    appSettings = disk;
    setLocale(disk.language);
    applySettingsToUI();
    applyI18nToShell();
    if (disk.theme && disk.theme !== state.theme) applyTheme(disk.theme, false);
    if (disk.mode && disk.mode !== state.mode) applyMode(disk.mode, false);
    // Restore last opened folder (or recent file's folder) so the Files tab immediately lists local .md files
    const fallbackFolder =
      disk.lastFolder ||
      (disk.recentFiles && disk.recentFiles.length > 0 ? dirName(disk.recentFiles[0]) || "" : "");
    if (!state.currentFolder && fallbackFolder) {
      state.currentFolder = fallbackFolder;
      void refreshFolderTree();
    }
    if (!state.currentPath && !state.content) {
      if (disk.startupBehavior === "restore") {
        const savedDraft = localStorage.getItem(DRAFT_KEY);
        if (savedDraft && savedDraft.trim().length > 0) {
          state.content = savedDraft;
          state.savedContent = savedDraft;
          editor.setValue(savedDraft);
          renderPreview();
          updateTitleAndBadge();
        }
      } else if (disk.startupBehavior === "welcome") {
        state.content = WELCOME_MARKDOWN;
        state.savedContent = WELCOME_MARKDOWN;
        editor.setValue(WELCOME_MARKDOWN);
        renderPreview();
        updateTitleAndBadge();
      }
    }
  });
  void bridge.getPendingOpenFile().then((pending) => {
    if (pending) void openFileByPath(pending);
  });
}

init();
