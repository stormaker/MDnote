export type Locale = "zh-CN" | "zh-TW" | "en";

export interface Messages {
  untitled: string;
  // Sidebar
  tabFiles: string;
  tabOutline: string;
  tabSearch: string;
  openFolder: string;
  open: string;
  newFile: string;
  noFolder: string;
  noMdFiles: string;
  outlineTitle: string;
  noHeadings: string;
  searchPlaceholder: string;
  searching: string;
  noMatches: string;
  openFolderToSearch: string;
  collapseSidebar: string;
  toggleSidebar: string;
  toggleSource: string;
  wordUnit: string;
  // Context menu
  ctxCut: string;
  ctxCopy: string;
  ctxPaste: string;
  ctxCopyHtml: string;
  ctxParagraph: string;
  ctxH1: string;
  ctxH2: string;
  ctxH3: string;
  ctxH4: string;
  ctxH5: string;
  ctxH6: string;
  ctxQuote: string;
  ctxOl: string;
  ctxUl: string;
  ctxTask: string;
  ctxPara: string;
  ctxFormat: string;
  ctxBold: string;
  ctxItalic: string;
  ctxStrike: string;
  ctxCode: string;
  ctxLink: string;
  ctxInsert: string;
  ctxToc: string;
  ctxTable: string;
  ctxMath: string;
  ctxCodeBlock: string;
  ctxImage: string;
  ctxHr: string;
  ctxViewMode: string;
  ctxWysiwyg: string;
  ctxSource: string;
  ctxExport: string;
  ctxExportHtml: string;
  ctxExportPdf: string;
  ctxExportDocx: string;
  // Export modal
  exportTitle: string;
  exportHtmlTitle: string;
  exportHtmlDesc: string;
  exportHtmlBtn: string;
  exportHtmlToc: string;
  exportPdfTitle: string;
  exportPdfBtn: string;
  exportPdfToc: string;
  exportPdfPaper: string;
  exportDocxTitle: string;
  exportDocxBtn: string;
  exportDocxToc: string;
  exportDocxNum: string;
  exportTemplate: string;
  exportDefaultTemplate: string;
  // Preferences
  prefsSearch: string;
  prefsFile: string;
  prefsEditor: string;
  prefsImage: string;
  prefsMarkdown: string;
  prefsExport: string;
  prefsAppearance: string;
  prefsGeneral: string;
  prefsStartup: string;
  prefsStartupRestore: string;
  prefsStartupNew: string;
  prefsStartupWelcome: string;
  prefsOutline: string;
  prefsOutlineCollapse: string;
  prefsDefaultExt: string;
  prefsSaveRecover: string;
  prefsLiveSave: string;
  prefsLiveSaveDelay: string;
  prefsRecent: string;
  prefsKeepRecent: string;
  prefsClearDraft: string;
  prefsTypography: string;
  prefsFontSize: string;
  prefsLineHeight: string;
  prefsMaxWidth: string;
  prefsMode: string;
  prefsFocusDefault: string;
  prefsImageInsert: string;
  prefsPasteAssets: string;
  prefsAssetsDir: string;
  prefsAssetsHint: string;
  prefsMdExt: string;
  prefsEnableMath: string;
  prefsEnableToc: string;
  prefsEnableTable: string;
  prefsExportDefaults: string;
  prefsExpHtmlToc: string;
  prefsExpPdfToc: string;
  prefsExpPdfSize: string;
  prefsExpDocxToc: string;
  prefsExpDocxNum: string;
  prefsPandocPath: string;
  prefsPandocPlaceholder: string;
  prefsThemeManage: string;
  prefsCurrentTheme: string;
  prefsImportTheme: string;
  prefsOpenThemes: string;
  prefsThemeHint: string;
  prefsLanguage: string;
  prefsAbout: string;
  prefsVersion: string;
  prefsConfigFile: string;
  prefsConfigHint: string;
  prefsReset: string;
  prefsResetBtn: string;
  prefsResetDone: string;
  // Toasts
  toastDraftCleared: string;
  toastFocusOn: string;
  toastCopiedHtml: string;
  toastSaved: string;
  toastFontSize: string;
  toastFontReset: string;
}

const zhCN: Messages = {
  untitled: "未命名",
  tabFiles: "文件",
  tabOutline: "大纲",
  tabSearch: "搜索",
  openFolder: "打开文件夹",
  open: "打开",
  newFile: "新建文件",
  noFolder: "没有打开的文件夹",
  noMdFiles: "暂无 Markdown 文件",
  outlineTitle: "大纲",
  noHeadings: "暂无标题",
  searchPlaceholder: "输入关键词回车搜索…",
  searching: "搜索中…",
  noMatches: "未找到匹配结果",
  openFolderToSearch: "请先打开一个文件夹",
  collapseSidebar: "收起侧边栏",
  toggleSidebar: "显示/隐藏侧边栏",
  toggleSource: "切换源代码 / 所见即所得",
  wordUnit: "词",
  ctxCut: "剪切",
  ctxCopy: "拷贝",
  ctxPaste: "粘贴",
  ctxCopyHtml: "复制为 HTML",
  ctxParagraph: "段落",
  ctxH1: "一级标题",
  ctxH2: "二级标题",
  ctxH3: "三级标题",
  ctxH4: "四级标题",
  ctxH5: "五级标题",
  ctxH6: "六级标题",
  ctxQuote: "引用",
  ctxOl: "有序列表",
  ctxUl: "无序列表",
  ctxTask: "任务列表",
  ctxPara: "段落",
  ctxFormat: "格式",
  ctxBold: "加粗",
  ctxItalic: "斜体",
  ctxStrike: "删除线",
  ctxCode: "行内代码",
  ctxLink: "超链接",
  ctxInsert: "插入",
  ctxToc: "目录 [TOC]",
  ctxTable: "表格",
  ctxMath: "数学公式块",
  ctxCodeBlock: "代码块",
  ctxImage: "图片",
  ctxHr: "水平分割线",
  ctxViewMode: "显示模式",
  ctxWysiwyg: "所见即所得",
  ctxSource: "源代码模式",
  ctxExport: "导出",
  ctxExportHtml: "导出 HTML…",
  ctxExportPdf: "导出 PDF…",
  ctxExportDocx: "Pandoc 导出 Word (.docx)…",
  exportTitle: "导出文档",
  exportHtmlTitle: "导出为 HTML",
  exportHtmlDesc: "独立单文件，内嵌主题 CSS、KaTeX 公式与代码高亮",
  exportHtmlBtn: "导出 HTML",
  exportHtmlToc: "包含分级目录 (TOC)",
  exportPdfTitle: "导出为 PDF",
  exportPdfBtn: "导出 PDF",
  exportPdfToc: "包含目录",
  exportPdfPaper: "纸张:",
  exportDocxTitle: "通过 Pandoc 导出 Word (.docx)",
  exportDocxBtn: "导出 Word",
  exportDocxToc: "自动生成目录",
  exportDocxNum: "章节编号",
  exportTemplate: "模板：",
  exportDefaultTemplate: "默认模板",
  prefsSearch: "查找…",
  prefsFile: "文件",
  prefsEditor: "编辑器",
  prefsImage: "图像",
  prefsMarkdown: "Markdown",
  prefsExport: "导出",
  prefsAppearance: "外观",
  prefsGeneral: "通用",
  prefsStartup: "启动选项",
  prefsStartupRestore: "恢复上次草稿",
  prefsStartupNew: "打开新文件",
  prefsStartupWelcome: "打开示例文档",
  prefsOutline: "大纲",
  prefsOutlineCollapse: "允许折叠和展开侧边栏的大纲视图",
  prefsDefaultExt: "默认文件类型 / 扩展名",
  prefsSaveRecover: "保存 & 恢复（Live Save）",
  prefsLiveSave: "编辑时静默自动保存",
  prefsLiveSaveDelay: "自动保存延迟 (ms)",
  prefsRecent: "最近使用的目录",
  prefsKeepRecent: "记录历史文件和文件夹",
  prefsClearDraft: "清除草稿缓存",
  prefsTypography: "排版",
  prefsFontSize: "正文字号 (px)",
  prefsLineHeight: "行高倍数",
  prefsMaxWidth: "写作区最大宽度 (px)",
  prefsMode: "模式",
  prefsFocusDefault: "启动时默认开启专注模式",
  prefsImageInsert: "插入图片时",
  prefsPasteAssets: "粘贴图片时自动保存到根目录下的子文件夹",
  prefsAssetsDir: "图片目录名称",
  prefsAssetsHint: "默认保存到当前文档根目录的 assets/ 文件夹，并使用相对路径引用。",
  prefsMdExt: "Markdown 扩展语法",
  prefsEnableMath: "启用 KaTeX 数学公式（$...$ / $$...$$）",
  prefsEnableToc: "启用文档内 [TOC] 目录渲染",
  prefsEnableTable: "启用 GFM 表格实时渲染",
  prefsExportDefaults: "HTML / PDF 默认导出选项",
  prefsExpHtmlToc: "HTML 默认包含分级目录",
  prefsExpPdfToc: "PDF 默认包含分级目录",
  prefsExpPdfSize: "PDF 默认纸张",
  prefsExpDocxToc: "Word 默认自动生成目录",
  prefsExpDocxNum: "Word 默认章节自动编号",
  prefsPandocPath: "自定义 Pandoc 路径",
  prefsPandocPlaceholder: "留空自动检测",
  prefsThemeManage: "主题管理",
  prefsCurrentTheme: "当前主题：",
  prefsImportTheme: "导入主题…",
  prefsOpenThemes: "打开主题文件夹",
  prefsThemeHint: "支持导入标准 CSS 主题文件，以及可选同名 JS 脚本。",
  prefsLanguage: "界面语言 / Language",
  prefsAbout: "关于 MDnote",
  prefsVersion: "版本 0.1.0",
  prefsConfigFile: "配置文件",
  prefsConfigHint: "所有设置自动持久化至：",
  prefsReset: "重置",
  prefsResetBtn: "恢复默认设置",
  prefsResetDone: "已恢复默认设置",
  toastDraftCleared: "已清除本地草稿缓存",
  toastFocusOn: "已进入专注模式（F8 退出）",
  toastCopiedHtml: "已复制为 HTML",
  toastSaved: "已保存",
  toastFontSize: "字体大小：",
  toastFontReset: "字体大小已重置为 16px",
};

const zhTW: Messages = {
  untitled: "未命名",
  tabFiles: "檔案",
  tabOutline: "大綱",
  tabSearch: "搜尋",
  openFolder: "開啟資料夾",
  open: "開啟",
  newFile: "新增檔案",
  noFolder: "尚未開啟資料夾",
  noMdFiles: "尚無 Markdown 檔案",
  outlineTitle: "大綱",
  noHeadings: "尚無標題",
  searchPlaceholder: "輸入關鍵字並按 Enter 搜尋…",
  searching: "搜尋中…",
  noMatches: "找不到符合的結果",
  openFolderToSearch: "請先開啟一個資料夾",
  collapseSidebar: "收合側邊欄",
  toggleSidebar: "顯示/隱藏側邊欄",
  toggleSource: "切換原始碼 / 所見即所得",
  wordUnit: "詞",
  ctxCut: "剪下",
  ctxCopy: "拷貝",
  ctxPaste: "貼上",
  ctxCopyHtml: "複製為 HTML",
  ctxParagraph: "段落",
  ctxH1: "標題 1",
  ctxH2: "標題 2",
  ctxH3: "標題 3",
  ctxH4: "標題 4",
  ctxH5: "標題 5",
  ctxH6: "標題 6",
  ctxQuote: "引用",
  ctxOl: "有序清單",
  ctxUl: "無序清單",
  ctxTask: "任務清單",
  ctxPara: "段落",
  ctxFormat: "格式",
  ctxBold: "粗體",
  ctxItalic: "斜體",
  ctxStrike: "刪除線",
  ctxCode: "行內程式碼",
  ctxLink: "超連結",
  ctxInsert: "插入",
  ctxToc: "目錄 [TOC]",
  ctxTable: "表格",
  ctxMath: "數學公式區塊",
  ctxCodeBlock: "程式碼區塊",
  ctxImage: "圖片",
  ctxHr: "水平分隔線",
  ctxViewMode: "顯示模式",
  ctxWysiwyg: "所見即所得",
  ctxSource: "原始碼模式",
  ctxExport: "匯出",
  ctxExportHtml: "匯出 HTML…",
  ctxExportPdf: "匯出 PDF…",
  ctxExportDocx: "Pandoc 匯出 Word (.docx)…",
  exportTitle: "匯出文件",
  exportHtmlTitle: "匯出為 HTML",
  exportHtmlDesc: "獨立單一檔案，內嵌主題 CSS、KaTeX 公式與程式碼高亮",
  exportHtmlBtn: "匯出 HTML",
  exportHtmlToc: "包含分級目錄 (TOC)",
  exportPdfTitle: "匯出為 PDF",
  exportPdfBtn: "匯出 PDF",
  exportPdfToc: "包含目錄",
  exportPdfPaper: "紙張:",
  exportDocxTitle: "透過 Pandoc 匯出 Word (.docx)",
  exportDocxBtn: "匯出 Word",
  exportDocxToc: "自動產生目錄",
  exportDocxNum: "章節編號",
  exportTemplate: "範本：",
  exportDefaultTemplate: "預設範本",
  prefsSearch: "尋找…",
  prefsFile: "檔案",
  prefsEditor: "編輯器",
  prefsImage: "圖片",
  prefsMarkdown: "Markdown",
  prefsExport: "匯出",
  prefsAppearance: "外觀",
  prefsGeneral: "一般",
  prefsStartup: "啟動選項",
  prefsStartupRestore: "還原上次草稿",
  prefsStartupNew: "開啟新檔案",
  prefsStartupWelcome: "開啟範例文件",
  prefsOutline: "大綱",
  prefsOutlineCollapse: "允許摺疊與展開側邊欄的大綱檢視",
  prefsDefaultExt: "預設檔案類型 / 副檔名",
  prefsSaveRecover: "儲存 & 復原（Live Save）",
  prefsLiveSave: "編輯時靜默自動儲存",
  prefsLiveSaveDelay: "自動儲存延遲 (ms)",
  prefsRecent: "最近使用的目錄",
  prefsKeepRecent: "記錄歷史檔案和資料夾",
  prefsClearDraft: "清除草稿快取",
  prefsTypography: "排版",
  prefsFontSize: "正文字體大小 (px)",
  prefsLineHeight: "行高倍數",
  prefsMaxWidth: "寫作區最大寬度 (px)",
  prefsMode: "模式",
  prefsFocusDefault: "啟動時預設開啟專注模式",
  prefsImageInsert: "插入圖片時",
  prefsPasteAssets: "貼上圖片時自動儲存到根目錄下的子資料夾",
  prefsAssetsDir: "圖片目錄名稱",
  prefsAssetsHint: "預設儲存到目前文件根目錄的 assets/ 資料夾，並使用相對路徑引用。",
  prefsMdExt: "Markdown 擴充語法",
  prefsEnableMath: "啟用 KaTeX 數學公式（$...$ / $$...$$）",
  prefsEnableToc: "啟用文件內 [TOC] 目錄渲染",
  prefsEnableTable: "啟用 GFM 表格即時渲染",
  prefsExportDefaults: "HTML / PDF 預設匯出選項",
  prefsExpHtmlToc: "HTML 預設包含分級目錄",
  prefsExpPdfToc: "PDF 預設包含分級目錄",
  prefsExpPdfSize: "PDF 預設紙張",
  prefsExpDocxToc: "Word 預設自動產生目錄",
  prefsExpDocxNum: "Word 預設章節自動編號",
  prefsPandocPath: "自訂 Pandoc 路徑",
  prefsPandocPlaceholder: "留空自動偵測",
  prefsThemeManage: "主題管理",
  prefsCurrentTheme: "目前主題：",
  prefsImportTheme: "匯入主題…",
  prefsOpenThemes: "開啟主題資料夾",
  prefsThemeHint: "支援匯入標準 CSS 主題檔案，以及選用同名 JS 指令碼。",
  prefsLanguage: "介面語言 / Language",
  prefsAbout: "關於 MDnote",
  prefsVersion: "版本 0.1.0",
  prefsConfigFile: "設定檔",
  prefsConfigHint: "所有設定自動持久化至：",
  prefsReset: "重設",
  prefsResetBtn: "還原預設設定",
  prefsResetDone: "已還原預設設定",
  toastDraftCleared: "已清除本機草稿快取",
  toastFocusOn: "已進入專注模式（F8 離開）",
  toastCopiedHtml: "已複製為 HTML",
  toastSaved: "已儲存",
  toastFontSize: "字體大小：",
  toastFontReset: "字體大小已重設為 16px",
};

const en: Messages = {
  untitled: "Untitled",
  tabFiles: "Files",
  tabOutline: "Outline",
  tabSearch: "Search",
  openFolder: "Open Folder",
  open: "Open",
  newFile: "New File",
  noFolder: "No folder open",
  noMdFiles: "No Markdown files found",
  outlineTitle: "Outline",
  noHeadings: "No headings yet",
  searchPlaceholder: "Search workspace (Enter)…",
  searching: "Searching…",
  noMatches: "No matches found",
  openFolderToSearch: "Open a folder first to search",
  collapseSidebar: "Collapse Sidebar",
  toggleSidebar: "Toggle Sidebar",
  toggleSource: "Toggle Source / Live Preview",
  wordUnit: "words",
  ctxCut: "Cut",
  ctxCopy: "Copy",
  ctxPaste: "Paste",
  ctxCopyHtml: "Copy as HTML",
  ctxParagraph: "Paragraph",
  ctxH1: "Heading 1",
  ctxH2: "Heading 2",
  ctxH3: "Heading 3",
  ctxH4: "Heading 4",
  ctxH5: "Heading 5",
  ctxH6: "Heading 6",
  ctxQuote: "Quote",
  ctxOl: "Ordered List",
  ctxUl: "Unordered List",
  ctxTask: "Task List",
  ctxPara: "Paragraph",
  ctxFormat: "Format",
  ctxBold: "Bold",
  ctxItalic: "Italic",
  ctxStrike: "Strikethrough",
  ctxCode: "Inline Code",
  ctxLink: "Hyperlink",
  ctxInsert: "Insert",
  ctxToc: "Table of Contents [TOC]",
  ctxTable: "Table",
  ctxMath: "Math Block",
  ctxCodeBlock: "Code Fence",
  ctxImage: "Image",
  ctxHr: "Horizontal Rule",
  ctxViewMode: "View Mode",
  ctxWysiwyg: "Live Preview",
  ctxSource: "Source Code Mode",
  ctxExport: "Export",
  ctxExportHtml: "Export HTML…",
  ctxExportPdf: "Export PDF…",
  ctxExportDocx: "Export Word (.docx) via Pandoc…",
  exportTitle: "Export Document",
  exportHtmlTitle: "Export as HTML",
  exportHtmlDesc: "Standalone HTML with theme CSS, KaTeX math & syntax highlight",
  exportHtmlBtn: "Export HTML",
  exportHtmlToc: "Include Table of Contents",
  exportPdfTitle: "Export as PDF",
  exportPdfBtn: "Export PDF",
  exportPdfToc: "Include TOC",
  exportPdfPaper: "Paper:",
  exportDocxTitle: "Export Word (.docx) via Pandoc",
  exportDocxBtn: "Export Word",
  exportDocxToc: "Auto-generate TOC",
  exportDocxNum: "Number sections",
  exportTemplate: "Template: ",
  exportDefaultTemplate: "Default",
  prefsSearch: "Search…",
  prefsFile: "Files",
  prefsEditor: "Editor",
  prefsImage: "Image",
  prefsMarkdown: "Markdown",
  prefsExport: "Export",
  prefsAppearance: "Appearance",
  prefsGeneral: "General",
  prefsStartup: "On Launch",
  prefsStartupRestore: "Restore last draft",
  prefsStartupNew: "Open new file",
  prefsStartupWelcome: "Open welcome guide",
  prefsOutline: "Outline",
  prefsOutlineCollapse: "Allow collapsing and expanding outline items",
  prefsDefaultExt: "Default file extension",
  prefsSaveRecover: "Save & Recovery (Live Save)",
  prefsLiveSave: "Auto-save silently while editing",
  prefsLiveSaveDelay: "Auto-save delay (ms)",
  prefsRecent: "Recent Locations",
  prefsKeepRecent: "Remember recent files and folders",
  prefsClearDraft: "Clear Draft Cache",
  prefsTypography: "Typography",
  prefsFontSize: "Font size (px)",
  prefsLineHeight: "Line height",
  prefsMaxWidth: "Content max width (px)",
  prefsMode: "Mode",
  prefsFocusDefault: "Enable Focus Mode on launch",
  prefsImageInsert: "When inserting images",
  prefsPasteAssets: "Save pasted images into a subfolder automatically",
  prefsAssetsDir: "Assets folder name",
  prefsAssetsHint: "Saves pasted images to assets/ in the current document root using relative paths.",
  prefsMdExt: "Markdown Extensions",
  prefsEnableMath: "Enable KaTeX math ($...$ / $$...$$)",
  prefsEnableToc: "Enable inline [TOC] rendering",
  prefsEnableTable: "Enable live GFM table rendering",
  prefsExportDefaults: "HTML / PDF Defaults",
  prefsExpHtmlToc: "Include TOC in HTML exports",
  prefsExpPdfToc: "Include TOC in PDF exports",
  prefsExpPdfSize: "Default PDF paper size",
  prefsExpDocxToc: "Auto-generate TOC in Word exports",
  prefsExpDocxNum: "Number sections in Word exports",
  prefsPandocPath: "Custom Pandoc path",
  prefsPandocPlaceholder: "Auto-detect when blank",
  prefsThemeManage: "Themes",
  prefsCurrentTheme: "Active theme: ",
  prefsImportTheme: "Import Theme…",
  prefsOpenThemes: "Open Themes Folder",
  prefsThemeHint: "Supports standard CSS theme files and optional companion JS scripts.",
  prefsLanguage: "Language / 界面语言",
  prefsAbout: "About MDnote",
  prefsVersion: "Version 0.1.0",
  prefsConfigFile: "Config File",
  prefsConfigHint: "All settings auto-persist to: ",
  prefsReset: "Reset",
  prefsResetBtn: "Restore Defaults",
  prefsResetDone: "Defaults restored",
  toastDraftCleared: "Draft cache cleared",
  toastFocusOn: "Focus Mode enabled (F8 to exit)",
  toastCopiedHtml: "Copied as HTML",
  toastSaved: "Saved",
  toastFontSize: "Font size: ",
  toastFontReset: "Font size reset to 16px",
};

const DICTS: Record<Locale, Messages> = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  en,
};

let currentLocale: Locale = "zh-CN";

export function setLocale(locale: Locale): void {
  currentLocale = DICTS[locale] ? locale : "zh-CN";
  document.documentElement.lang = currentLocale;
}

export function getLocale(): Locale {
  return currentLocale;
}

export function t(): Messages {
  return DICTS[currentLocale];
}
