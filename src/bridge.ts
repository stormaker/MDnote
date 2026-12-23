import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open, save } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type {
  CustomThemeInfo,
  ExportResult,
  FileEntry,
  FileInfo,
  SearchMatch,
  ToolStatus,
} from "./types";

export const bridge = {
  async readFile(path: string): Promise<FileInfo> {
    return invoke<FileInfo>("fs_read_file", { path });
  },

  async writeFile(path: string, content: string): Promise<void> {
    await invoke("watch_note_local_write");
    return invoke<void>("fs_write_file", { path, content });
  },

  async createFile(dir: string, name: string): Promise<string> {
    return invoke<string>("fs_create_file", { dir, name });
  },

  async renameEntry(oldPath: string, newName: string): Promise<string> {
    return invoke<string>("fs_rename_entry", { oldPath, newName });
  },

  async deleteEntry(path: string): Promise<void> {
    return invoke<void>("fs_delete_entry", { path });
  },

  async listDir(path: string): Promise<FileEntry[]> {
    return invoke<FileEntry[]>("fs_list_dir", { path });
  },

  async searchInFolder(folder: string, query: string): Promise<SearchMatch[]> {
    return invoke<SearchMatch[]>("fs_search_in_folder", { folder, query });
  },

  async saveImageToAssets(
    baseDir: string,
    fileName: string,
    bytes: number[]
  ): Promise<{ abs_path: string; rel_path: string; file_name: string }> {
    return invoke("fs_save_image_to_assets", { baseDir, fileName, bytes });
  },

  async revealInFinder(path: string): Promise<void> {
    return invoke<void>("reveal_in_finder", { path });
  },

  async watchFile(path: string): Promise<void> {
    return invoke<void>("watch_file", { path });
  },

  async unwatchFile(): Promise<void> {
    return invoke<void>("unwatch_file");
  },

  async checkPandoc(): Promise<ToolStatus> {
    return invoke<ToolStatus>("check_pandoc_status");
  },

  async checkPdfEngine(): Promise<ToolStatus> {
    return invoke<ToolStatus>("check_pdf_engine_status");
  },

  async exportHtml(outputPath: string, htmlDocument: string): Promise<ExportResult> {
    return invoke<ExportResult>("export_html", {
      options: { output_path: outputPath, html_document: htmlDocument },
    });
  },

  async exportPdf(
    outputPath: string,
    htmlDocument: string,
    pageSize = "A4",
    baseDir: string | null = null
  ): Promise<ExportResult> {
    return invoke<ExportResult>("export_pdf", {
      options: {
        output_path: outputPath,
        html_document: htmlDocument,
        page_size: pageSize,
        base_dir: baseDir,
      },
    });
  },

  async exportDocxPandoc(params: {
    outputPath: string;
    markdown: string;
    sourceDir: string | null;
    toc: boolean;
    numberSections: boolean;
    referenceDoc: string | null;
    pandocPath: string | null;
  }): Promise<ExportResult> {
    return invoke<ExportResult>("export_docx_pandoc", {
      options: {
        output_path: params.outputPath,
        markdown: params.markdown,
        source_dir: params.sourceDir,
        toc: params.toc,
        number_sections: params.numberSections,
        reference_doc: params.referenceDoc,
        pandoc_path: params.pandocPath,
      },
    });
  },

  async themesList(): Promise<CustomThemeInfo[]> {
    return invoke<CustomThemeInfo[]>("themes_list");
  },

  async themesImportCss(sourcePath: string): Promise<CustomThemeInfo> {
    return invoke<CustomThemeInfo>("themes_import_css", { sourcePath });
  },

  async themesOpenDir(): Promise<void> {
    return invoke<void>("themes_open_dir");
  },

  async settingsGetPath(): Promise<string> {
    return invoke<string>("settings_get_path");
  },

  async settingsLoad(): Promise<string> {
    return invoke<string>("settings_load");
  },

  async settingsSave(jsonContent: string): Promise<string> {
    return invoke<string>("settings_save", { jsonContent });
  },

  async openCssDialog(): Promise<string | null> {
    const res = await open({
      multiple: false,
      filters: [{ name: "CSS 主题文件", extensions: ["css"] }],
    });
    return typeof res === "string" ? res : null;
  },

  async openMarkdownDialog(): Promise<string | null> {
    const res = await open({
      multiple: false,
      filters: [
        {
          name: "Markdown / Text",
          extensions: ["md", "markdown", "mmd", "mdown", "mkd", "txt", "rmd", "qmd", "mdx"],
        },
      ],
    });
    return typeof res === "string" ? res : null;
  },

  async openFolderDialog(): Promise<string | null> {
    const res = await open({
      directory: true,
      multiple: false,
    });
    return typeof res === "string" ? res : null;
  },

  async openDocxTemplateDialog(): Promise<string | null> {
    const res = await open({
      multiple: false,
      filters: [{ name: "Word 模板 (.docx)", extensions: ["docx"] }],
    });
    return typeof res === "string" ? res : null;
  },

  async saveMarkdownDialog(defaultName = "Untitled.md"): Promise<string | null> {
    return save({
      defaultPath: defaultName,
      filters: [
        { name: "Markdown", extensions: ["md", "markdown"] },
        { name: "Text", extensions: ["txt"] },
      ],
    });
  },

  async saveExportDialog(
    defaultName: string,
    label: string,
    ext: string
  ): Promise<string | null> {
    return save({
      defaultPath: defaultName,
      filters: [{ name: label, extensions: [ext] }],
    });
  },

  async setWindowTitle(title: string): Promise<void> {
    try {
      await getCurrentWindow().setTitle(title);
    } catch {
      document.title = title;
    }
  },

  async destroyWindow(): Promise<void> {
    await getCurrentWindow().destroy();
  },

  onCloseRequested(cb: (prevent: () => void) => void | Promise<void>): Promise<UnlistenFn> {
    return getCurrentWindow().onCloseRequested((event) => {
      return cb(() => event.preventDefault());
    });
  },

  async getPendingOpenFile(): Promise<string | null> {
    return invoke<string | null>("get_pending_open_file");
  },

  onOpenFilePath(cb: (path: string) => void): Promise<UnlistenFn> {
    return listen<string>("open-file-path", (event) => cb(event.payload));
  },

  onMenuAction(cb: (actionId: string) => void): Promise<UnlistenFn> {
    return listen<string>("menu-action", (event) => cb(event.payload));
  },

  onFileChanged(cb: (path: string) => void): Promise<UnlistenFn> {
    return listen<string>("file-changed", (event) => cb(event.payload));
  },

  onFileDrop(cb: (paths: string[]) => void): Promise<UnlistenFn> {
    return getCurrentWindow().onDragDropEvent((event) => {
      if (event.payload.type === "drop") {
        cb(event.payload.paths);
      }
    });
  },
};
