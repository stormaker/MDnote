import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from "@codemirror/view";
import type { Range } from "@codemirror/state";
import { renderInlineMarkdown, renderKatex } from "./markdown";
import { renderMermaidSvg } from "./mermaid";
import { renderBpmnSvg } from "./bpmn";
import { openDiagramLightbox } from "./diagramModal";

class MathWidget extends WidgetType {
  constructor(
    private readonly tex: string,
    private readonly display: boolean
  ) {
    super();
  }

  eq(other: MathWidget): boolean {
    return this.tex === other.tex && this.display === other.display;
  }

  toDOM(): HTMLElement {
    const el = document.createElement(this.display ? "div" : "span");
    el.className = this.display
      ? "cm-live-math-block"
      : "cm-live-math-inline";
    el.innerHTML = renderKatex(this.tex, this.display);
    return el;
  }

  ignoreEvent(): boolean {
    return false;
  }
}

class HrWidget extends WidgetType {
  toDOM(): HTMLElement {
    const hr = document.createElement("hr");
    hr.className = "cm-live-hr";
    return hr;
  }
}

class TocWidget extends WidgetType {
  constructor(private readonly items: Array<{ level: number; text: string }>) {
    super();
  }

  eq(other: TocWidget): boolean {
    if (this.items.length !== other.items.length) return false;
    return this.items.every(
      (item, i) => item.level === other.items[i].level && item.text === other.items[i].text
    );
  }

  toDOM(view: EditorView): HTMLElement {
    const nav = document.createElement("nav");
    nav.className = "mdnote-toc cm-live-toc-widget";
    const title = document.createElement("div");
    title.className = "mdnote-toc-title";
    title.textContent = "目录";
    nav.appendChild(title);

    if (this.items.length === 0) {
      const empty = document.createElement("div");
      empty.className = "mdnote-toc-empty";
      empty.textContent = "暂无标题";
      nav.appendChild(empty);
      return nav;
    }

    const minLevel = Math.min(...this.items.map((i) => i.level));
    const ul = document.createElement("ul");
    for (const item of this.items) {
      const li = document.createElement("li");
      li.style.paddingLeft = `${(item.level - minLevel) * 16}px`;
      const a = document.createElement("a");
      a.href = "#";
      a.textContent = item.text;
      a.addEventListener("mousedown", (e) => {
        e.preventDefault();
        for (let i = 1; i <= view.state.doc.lines; i++) {
          const m = view.state.doc.line(i).text.match(/^#{1,6}\s+(.+)$/);
          if (m && m[1].trim() === item.text) {
            const target = view.state.doc.line(i);
            view.dispatch({ selection: { anchor: target.from }, scrollIntoView: true });
            view.focus();
            break;
          }
        }
      });
      li.appendChild(a);
      ul.appendChild(li);
    }
    nav.appendChild(ul);
    return nav;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

class MermaidWidget extends WidgetType {
  constructor(private readonly code: string) {
    super();
  }

  eq(other: MermaidWidget): boolean {
    return this.code === other.code;
  }

  toDOM(): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = "cm-live-mermaid";
    wrap.title = "点击放大查看";
    wrap.textContent = "Rendering diagram…";
    const isDark = document.body.getAttribute("data-theme") === "night";
    let renderedSvg = "";
    void renderMermaidSvg(this.code, isDark).then((res) => {
      if (res.ok) {
        renderedSvg = res.svg;
        wrap.innerHTML = res.svg;
      } else {
        wrap.classList.add("is-error");
        wrap.title = "";
        wrap.textContent = `Mermaid syntax error: ${res.error}`;
      }
    });
    wrap.addEventListener("mousedown", (e) => {
      if (renderedSvg) {
        e.preventDefault();
        e.stopPropagation();
        openDiagramLightbox(renderedSvg);
      }
    });
    return wrap;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

class BpmnWidget extends WidgetType {
  constructor(private readonly xml: string) {
    super();
  }

  eq(other: BpmnWidget): boolean {
    return this.xml === other.xml;
  }

  toDOM(): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = "cm-live-mermaid cm-live-bpmn";
    wrap.title = "BPMN 2.0 — 点击放大查看";
    wrap.textContent = "Rendering BPMN 2.0 diagram…";
    let renderedSvg = "";
    void renderBpmnSvg(this.xml).then((res) => {
      if (res.ok) {
        renderedSvg = res.svg;
        wrap.innerHTML = res.svg;
      } else {
        wrap.classList.add("is-error");
        wrap.title = "";
        wrap.textContent = `BPMN 2.0 error: ${res.error}`;
      }
    });
    wrap.addEventListener("mousedown", (e) => {
      if (renderedSvg) {
        e.preventDefault();
        e.stopPropagation();
        openDiagramLightbox(renderedSvg);
      }
    });
    return wrap;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

class TableWidget extends WidgetType {
  constructor(
    private readonly headers: string[],
    private readonly rows: string[][]
  ) {
    super();
  }

  eq(other: TableWidget): boolean {
    return (
      JSON.stringify(this.headers) === JSON.stringify(other.headers) &&
      JSON.stringify(this.rows) === JSON.stringify(other.rows)
    );
  }

  toDOM(): HTMLElement {
    const table = document.createElement("table");
    table.className = "cm-live-table";
    const thead = document.createElement("thead");
    const tr = document.createElement("tr");
    for (const h of this.headers) {
      const th = document.createElement("th");
      th.innerHTML = renderInlineMarkdown(h.trim());
      tr.appendChild(th);
    }
    thead.appendChild(tr);
    table.appendChild(thead);

    if (this.rows.length > 0) {
      const tbody = document.createElement("tbody");
      for (const row of this.rows) {
        const btr = document.createElement("tr");
        for (let i = 0; i < this.headers.length; i++) {
          const td = document.createElement("td");
          td.innerHTML = renderInlineMarkdown((row[i] ?? "").trim());
          btr.appendChild(td);
        }
        tbody.appendChild(btr);
      }
      table.appendChild(tbody);
    }
    return table;
  }

  ignoreEvent(): boolean {
    return false;
  }
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|");
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") && !trimmed.includes("-")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length >= 1 && cells.every((c) => /^\s*:?-{2,}:?\s*$/.test(c));
}

class CheckboxWidget extends WidgetType {
  constructor(private readonly checked: boolean) {
    super();
  }

  eq(other: CheckboxWidget): boolean {
    return this.checked === other.checked;
  }

  toDOM(): HTMLElement {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = this.checked;
    input.disabled = true;
    input.className = "cm-live-checkbox";
    return input;
  }
}

function activeLineNumbers(view: EditorView): Set<number> {
  // In read-only reading mode, never unfold Markdown syntax on click!
  if (document.body.getAttribute("data-mode") === "read") {
    return new Set<number>();
  }
  const set = new Set<number>();
  for (const r of view.state.selection.ranges) {
    const startLine = view.state.doc.lineAt(r.from).number;
    const endLine = view.state.doc.lineAt(r.to).number;
    for (let l = startLine; l <= endLine; l++) set.add(l);
  }
  return set;
}

/**
 * Push a non-overlapping inline replace/mark decoration on a single line.
 * Tracks claimed intervals so CodeMirror 6 never receives conflicting ranges.
 */
function addSingleLineDeco(
  decos: Range<Decoration>[],
  claimed: Array<[number, number]>,
  from: number,
  to: number,
  deco: Decoration
): boolean {
  if (to <= from) return false;
  for (const [cs, ce] of claimed) {
    if (from < ce && to > cs) return false;
  }
  claimed.push([from, to]);
  decos.push(deco.range(from, to));
  return true;
}

function buildLiveDecorations(view: EditorView): DecorationSet {
  const active = activeLineNumbers(view);
  const decos: Range<Decoration>[] = [];
  const doc = view.state.doc;

  // Pre-scan fenced code, mermaid diagrams & multi-line math blocks across the whole doc safely
  // (NEVER emit cross-newline Decoration.replace from a ViewPlugin!)
  let inFence = false;
  let inMermaid = false;
  let inBpmn = false;
  let inMathBlock = false;
  const fenceLines = new Set<number>();
  const mermaidBlockInfo = new Map<
    number,
    { role: "open" | "skip"; code?: string; kind: "mermaid" | "bpmn"; anyActive: boolean }
  >();
  let currentMermaidLines: number[] = [];
  let currentMermaidCode: string[] = [];
  const mathBlockInfo = new Map<
    number,
    { role: "open" | "body" | "close"; tex?: string; anyActive: boolean }
  >();

  let currentMathLines: number[] = [];
  let currentMathTex: string[] = [];

  for (let i = 1; i <= doc.lines; i++) {
    const text = doc.line(i).text;
    const trimmed = text.trim();
    if (!inMathBlock && !inFence && /^```(mermaid|bpmn2?\.?0?)\s*$/i.test(trimmed)) {
      inFence = true;
      if (/bpmn/i.test(trimmed)) {
        inBpmn = true;
      } else {
        inMermaid = true;
      }
      currentMermaidLines = [i];
      currentMermaidCode = [];
      continue;
    }
    if (inMermaid || inBpmn) {
      currentMermaidLines.push(i);
      if (/^```\s*$/.test(trimmed)) {
        const anyActive = currentMermaidLines.some((ln) => active.has(ln));
        const openLn = currentMermaidLines[0];
        const kind: "mermaid" | "bpmn" = inBpmn ? "bpmn" : "mermaid";
        mermaidBlockInfo.set(openLn, {
          role: "open",
          code: currentMermaidCode.join("\n"),
          kind,
          anyActive,
        });
        for (let k = 1; k < currentMermaidLines.length; k++) {
          mermaidBlockInfo.set(currentMermaidLines[k], { role: "skip", kind, anyActive });
        }
        inFence = false;
        inMermaid = false;
        inBpmn = false;
        currentMermaidLines = [];
        currentMermaidCode = [];
      } else {
        currentMermaidCode.push(text);
      }
      continue;
    }
    if (/^```/.test(trimmed) && !inMathBlock) {
      fenceLines.add(i);
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      fenceLines.add(i);
      continue;
    }
    if (!inMathBlock && text.trim() === "$$") {
      inMathBlock = true;
      currentMathLines = [i];
      currentMathTex = [];
      continue;
    }
    if (inMathBlock) {
      currentMathLines.push(i);
      if (text.trim() === "$$") {
        const anyActive = currentMathLines.some((ln) => active.has(ln));
        const openLn = currentMathLines[0];
        const closeLn = currentMathLines[currentMathLines.length - 1];
        mathBlockInfo.set(openLn, { role: "open", anyActive });
        for (let k = 1; k < currentMathLines.length - 1; k++) {
          mathBlockInfo.set(currentMathLines[k], {
            role: "body",
            tex: k === 1 ? currentMathTex.join("\n") : undefined,
            anyActive,
          });
        }
        mathBlockInfo.set(closeLn, { role: "close", anyActive });
        inMathBlock = false;
        currentMathLines = [];
        currentMathTex = [];
      } else {
        currentMathTex.push(text);
      }
    }
  }

  // Collect headings once for live [TOC] widget rendering
  const tocItems: Array<{ level: number; text: string }> = [];
  let scanFence = false;
  for (let i = 1; i <= doc.lines; i++) {
    const t = doc.line(i).text;
    if (/^```/.test(t.trim())) {
      scanFence = !scanFence;
      continue;
    }
    if (scanFence) continue;
    const hm = t.match(/^(#{1,6})\s+(.+)$/);
    if (hm) {
      tocItems.push({ level: hm[1].length, text: hm[2].trim() });
    }
  }

  // Pre-scan GFM tables safely (never emit cross-newline Decoration.replace in a ViewPlugin)
  const tableLineInfo = new Map<
    number,
    { role: "head" | "skip"; headers?: string[]; rows?: string[][]; anyActive: boolean }
  >();
  for (let i = 1; i < doc.lines; i++) {
    if (fenceLines.has(i) || mermaidBlockInfo.has(i) || mathBlockInfo.has(i)) continue;
    const headText = doc.line(i).text;
    const sepText = doc.line(i + 1).text;
    if (headText.includes("|") && isTableSeparator(sepText)) {
      const headers = splitTableRow(headText);
      const rows: string[][] = [];
      const lineNums = [i, i + 1];
      let j = i + 2;
      while (j <= doc.lines && !fenceLines.has(j) && !mathBlockInfo.has(j)) {
        const rt = doc.line(j).text;
        if (!rt.trim() || !rt.includes("|")) break;
        rows.push(splitTableRow(rt));
        lineNums.push(j);
        j++;
      }
      const anyActive = lineNums.some((ln) => active.has(ln));
      tableLineInfo.set(i, { role: "head", headers, rows, anyActive });
      for (let k = 1; k < lineNums.length; k++) {
        tableLineInfo.set(lineNums[k], { role: "skip", anyActive });
      }
      i = j - 1;
    }
  }

  for (const { from, to } of view.visibleRanges) {
    const firstLine = doc.lineAt(from).number;
    const lastLine = doc.lineAt(to).number;

    for (let lineNo = firstLine; lineNo <= lastLine; lineNo++) {
      const line = doc.line(lineNo);
      const text = line.text;
      const isCursorLine = active.has(lineNo);

      if (fenceLines.has(lineNo)) {
        decos.push(Decoration.line({ class: "cm-live-codeblock-line" }).range(line.from));
        continue;
      }

      const mm = mermaidBlockInfo.get(lineNo);
      if (mm) {
        if (!mm.anyActive) {
          if (mm.role === "open" && mm.code !== undefined) {
            const widget =
              mm.kind === "bpmn"
                ? new BpmnWidget(mm.code)
                : new MermaidWidget(mm.code);
            decos.push(Decoration.replace({ widget }).range(line.from, line.to));
          } else {
            decos.push(Decoration.line({ class: "cm-live-math-delim-line" }).range(line.from));
            if (line.to > line.from) {
              decos.push(Decoration.replace({}).range(line.from, line.to));
            }
          }
        } else {
          decos.push(Decoration.line({ class: "cm-live-codeblock-line" }).range(line.from));
        }
        continue;
      }

      const tb = tableLineInfo.get(lineNo);
      if (tb) {
        if (!tb.anyActive) {
          if (tb.role === "head" && tb.headers) {
            decos.push(
              Decoration.replace({
                widget: new TableWidget(tb.headers, tb.rows ?? []),
              }).range(line.from, line.to)
            );
          } else {
            decos.push(Decoration.line({ class: "cm-live-math-delim-line" }).range(line.from));
            if (line.to > line.from) {
              decos.push(Decoration.replace({}).range(line.from, line.to));
            }
          }
        }
        continue;
      }

      const mb = mathBlockInfo.get(lineNo);
      if (mb) {
        if (!mb.anyActive) {
          if (mb.role === "open" || mb.role === "close") {
            decos.push(Decoration.line({ class: "cm-live-math-delim-line" }).range(line.from));
            if (line.to > line.from) {
              decos.push(Decoration.replace({}).range(line.from, line.to));
            }
          } else if (mb.tex !== undefined) {
            decos.push(
              Decoration.replace({
                widget: new MathWidget(mb.tex, true),
              }).range(line.from, line.to)
            );
          } else if (line.to > line.from) {
            decos.push(Decoration.replace({}).range(line.from, line.to));
          }
        }
        continue;
      }

      // Single-line block math $$...$$
      const singleBlockMath = text.match(/^\$\$(.+)\$\$$/);
      if (singleBlockMath && !isCursorLine) {
        decos.push(
          Decoration.replace({
            widget: new MathWidget(singleBlockMath[1], true),
          }).range(line.from, line.to)
        );
        continue;
      }

      // Standalone [TOC] -> render live interactive Table of Contents widget
      if (/^\s*\[TOC\]\s*$/i.test(text) && !isCursorLine) {
        decos.push(
          Decoration.replace({ widget: new TocWidget(tocItems) }).range(line.from, line.to)
        );
        continue;
      }

      // Horizontal rule
      if (/^\s*(---|\*\*\*|___)\s*$/.test(text) && !isCursorLine) {
        decos.push(
          Decoration.replace({ widget: new HrWidget() }).range(line.from, line.to)
        );
        continue;
      }

      const claimed: Array<[number, number]> = [];

      // Headings H1-H6
      const heading = text.match(/^(#{1,6})(\s+)(.*)$/);
      if (heading) {
        const level = heading[1].length;
        decos.push(
          Decoration.line({ class: `cm-live-h cm-live-h${level}` }).range(line.from)
        );
        if (!isCursorLine) {
          addSingleLineDeco(
            decos,
            claimed,
            line.from,
            line.from + heading[1].length + heading[2].length,
            Decoration.replace({})
          );
        }
      }

      // Blockquote
      const quote = text.match(/^(>\s?)/);
      if (quote) {
        decos.push(Decoration.line({ class: "cm-live-quote" }).range(line.from));
        if (!isCursorLine) {
          addSingleLineDeco(
            decos,
            claimed,
            line.from,
            line.from + quote[1].length,
            Decoration.replace({})
          );
        }
      }

      // Task list checkbox
      const task = text.match(/^(\s*[-*+]\s+)(\[([ xX])\])\s/);
      if (task && !isCursorLine) {
        const boxStart = line.from + task[1].length;
        const boxEnd = boxStart + task[2].length;
        addSingleLineDeco(
          decos,
          claimed,
          boxStart,
          boxEnd,
          Decoration.replace({
            widget: new CheckboxWidget(task[3].toLowerCase() === "x"),
          })
        );
      }

      if (isCursorLine) continue;

      // Inline code `...` (highest priority so markers inside code aren't parsed)
      for (const m of text.matchAll(/`([^`]+)`/g)) {
        if (m.index === undefined) continue;
        const s = line.from + m.index;
        const e = s + m[0].length;
        if (s + 1 >= e - 1) continue;
        if (!claimed.some(([cs, ce]) => s < ce && e > cs)) {
          claimed.push([s, e]);
          decos.push(Decoration.replace({}).range(s, s + 1));
          decos.push(Decoration.mark({ class: "cm-live-code" }).range(s + 1, e - 1));
          decos.push(Decoration.replace({}).range(e - 1, e));
        }
      }

      // Inline math $...$
      for (const m of text.matchAll(/(?<!\$)\$(?!\$)([^$\n]+?)\$(?!\$)/g)) {
        if (m.index === undefined) continue;
        const s = line.from + m.index;
        const e = s + m[0].length;
        addSingleLineDeco(
          decos,
          claimed,
          s,
          e,
          Decoration.replace({ widget: new MathWidget(m[1], false) })
        );
      }

      // Links [text](url)
      for (const m of text.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)) {
        if (m.index === undefined) continue;
        if (m.index > 0 && text[m.index - 1] === "!") continue;
        const s = line.from + m.index;
        const e = s + m[0].length;
        if (!claimed.some(([cs, ce]) => s < ce && e > cs)) {
          claimed.push([s, e]);
          decos.push(Decoration.replace({}).range(s, s + 1));
          decos.push(
            Decoration.mark({ class: "cm-live-link" }).range(s + 1, s + 1 + m[1].length)
          );
          decos.push(Decoration.replace({}).range(s + 1 + m[1].length, e));
        }
      }

      // Bold **...** (supports nested inline code and `*` inside code, e.g. **`File.editor.*`**)
      for (const m of text.matchAll(/\*\*(.+?)\*\*/g)) {
        if (m.index === undefined) continue;
        const s = line.from + m.index;
        const e = s + m[0].length;
        if (s + 2 >= e - 2) continue;
        // Only require delimiter pairs themselves not to overlap already-replaced tokens (like inline code)
        const openOverlap = claimed.some(([cs, ce]) => s < ce && s + 2 > cs);
        const closeOverlap = claimed.some(([cs, ce]) => e - 2 < ce && e > cs);
        if (!openOverlap && !closeOverlap) {
          claimed.push([s, s + 2]);
          claimed.push([e - 2, e]);
          decos.push(Decoration.replace({}).range(s, s + 2));
          decos.push(Decoration.mark({ class: "cm-live-bold" }).range(s + 2, e - 2));
          decos.push(Decoration.replace({}).range(e - 2, e));
        }
      }

      // Strikethrough ~~...~~
      for (const m of text.matchAll(/~~([^~]+)~~/g)) {
        if (m.index === undefined) continue;
        const s = line.from + m.index;
        const e = s + m[0].length;
        if (s + 2 >= e - 2) continue;
        if (!claimed.some(([cs, ce]) => s < ce && e > cs)) {
          claimed.push([s, e]);
          decos.push(Decoration.replace({}).range(s, s + 2));
          decos.push(Decoration.mark({ class: "cm-live-strike" }).range(s + 2, e - 2));
          decos.push(Decoration.replace({}).range(e - 2, e));
        }
      }
    }
  }

  decos.sort((a, b) => a.from - b.from || a.to - b.to);
  return Decoration.set(decos, true);
}

export const wysiwygLivePreview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildLiveDecorations(view);
    }
    update(update: ViewUpdate): void {
      if (update.docChanged || update.selectionSet || update.viewportChanged) {
        this.decorations = buildLiveDecorations(update.view);
      }
    }
  },
  {
    decorations: (v) => v.decorations,
  }
);
