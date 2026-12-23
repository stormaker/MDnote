export type ThemeId = string; // built-in ("github" | "newsprint" | "night") or "custom:<name>"
export type ViewMode = "wysiwyg" | "source" | "read";
export type SidebarTab = "files" | "recent" | "outline" | "search";

export interface CustomThemeInfo {
  id: string;
  name: string;
  css_path: string;
  js_path: string | null;
  css_content: string;
  js_content: string | null;
}

export interface FileEntry {
  name: string;
  path: string;
  is_dir: boolean;
  extension: string | null;
  children: FileEntry[] | null;
}

export interface FileInfo {
  path: string;
  name: string;
  size_bytes: number;
  content: string;
}

export interface SearchMatch {
  path: string;
  file_name: string;
  line: number;
  snippet: string;
}

export interface ToolStatus {
  available: boolean;
  path: string | null;
  version: string | null;
}

export interface ExportResult {
  output_path: string;
  size_bytes: number;
  engine: string;
}

export interface OutlineItem {
  id: string;
  level: number;
  text: string;
  line?: number;
}
