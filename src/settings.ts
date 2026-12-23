import { bridge } from "./bridge";

export type StartupBehavior = "restore" | "new" | "welcome";

export interface AppSettings {
  // 文件
  startupBehavior: StartupBehavior;
  outlineCollapsible: boolean;
  defaultExtension: string;
  liveSaveEnabled: boolean;
  liveSaveDelayMs: number;
  keepRecentHistory: boolean;
  // 编辑器
  fontSize: number;
  lineHeight: number;
  contentMaxWidth: number;
  focusModeDefault: boolean;
  // 图像
  pasteImageToAssets: boolean;
  imageAssetsDir: string;
  // Markdown
  enableMath: boolean;
  enableToc: boolean;
  enableTables: boolean;
  // 导出
  exportHtmlToc: boolean;
  exportPdfSize: "A4" | "Letter";
  exportPdfToc: boolean;
  exportDocxToc: boolean;
  exportDocxNumberSections: boolean;
  pandocCustomPath: string;
  // 外观状态
  language: "zh-CN" | "zh-TW" | "en";
  theme: string;
  mode: "wysiwyg" | "source";
  recentFiles: string[];
  lastFolder: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  startupBehavior: "new",
  outlineCollapsible: true,
  defaultExtension: ".md",
  liveSaveEnabled: true,
  liveSaveDelayMs: 600,
  keepRecentHistory: true,

  fontSize: 16,
  lineHeight: 1.75,
  contentMaxWidth: 840,
  focusModeDefault: false,

  pasteImageToAssets: true,
  imageAssetsDir: "assets",

  enableMath: true,
  enableToc: true,
  enableTables: true,

  exportHtmlToc: true,
  exportPdfSize: "A4",
  exportPdfToc: false,
  exportDocxToc: true,
  exportDocxNumberSections: false,
  pandocCustomPath: "",

  language: "zh-CN",
  theme: "github",
  mode: "wysiwyg",
  recentFiles: [],
  lastFolder: "",
};

const SETTINGS_KEY = "mdnote-settings-v1";
let persistTimer: number | null = null;
let cachedSettingsPath = "";

export function getCachedSettingsPath(): string {
  return cachedSettingsPath;
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function loadSettingsFromDisk(): Promise<AppSettings> {
  try {
    cachedSettingsPath = await bridge.settingsGetPath();
    const raw = await bridge.settingsLoad();
    const parsed = JSON.parse(raw || "{}") as Partial<AppSettings>;
    const merged: AppSettings = { ...DEFAULT_SETTINGS, ...parsed };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return loadSettings();
  }
}

export function saveSettings(settings: AppSettings): void {
  const json = JSON.stringify(settings, null, 2);
  try {
    localStorage.setItem(SETTINGS_KEY, json);
  } catch {
    // ignore storage errors
  }
  if (persistTimer) window.clearTimeout(persistTimer);
  persistTimer = window.setTimeout(() => {
    void bridge.settingsSave(json).catch(() => {});
  }, 120);
}

export function resetSettings(): AppSettings {
  const next = { ...DEFAULT_SETTINGS };
  saveSettings(next);
  return next;
}
