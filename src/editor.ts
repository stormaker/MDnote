import { Compartment, EditorState } from "@codemirror/state";
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  drawSelection,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import {
  defaultHighlightStyle,
  syntaxHighlighting,
  bracketMatching,
} from "@codemirror/language";
import { searchKeymap } from "@codemirror/search";
import { wysiwygLivePreview } from "./livePreview";

export class MarkdownEditor {
  public readonly view: EditorView;
  private onChangeCb: (doc: string) => void;
  private onScrollCb: (ratio: number) => void;
  private suppressScroll = false;
  private liveCompartment = new Compartment();
  private gutterCompartment = new Compartment();
  private readOnlyCompartment = new Compartment();

  constructor(
    container: HTMLElement,
    initialDoc: string,
    onChange: (doc: string) => void,
    onScroll: (ratio: number) => void,
    initialWysiwyg = true
  ) {
    this.onChangeCb = onChange;
    this.onScrollCb = onScroll;

    const state = EditorState.create({
      doc: initialDoc,
      extensions: [
        this.gutterCompartment.of(initialWysiwyg ? [] : lineNumbers()),
        this.readOnlyCompartment.of(EditorState.readOnly.of(false)),
        highlightActiveLine(),
        drawSelection(),
        bracketMatching(),
        history(),
        markdown({ base: markdownLanguage, codeLanguages: languages }),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        this.liveCompartment.of(initialWysiwyg ? wysiwygLivePreview : []),
        EditorView.lineWrapping,
        keymap.of([
          indentWithTab,
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            this.onChangeCb(update.state.doc.toString());
          }
        }),
      ],
    });

    this.view = new EditorView({
      state,
      parent: container,
    });

    this.view.scrollDOM.addEventListener("scroll", () => {
      if (this.suppressScroll) {
        this.suppressScroll = false;
        return;
      }
      const el = this.view.scrollDOM;
      const max = el.scrollHeight - el.clientHeight;
      if (max > 0) {
        this.onScrollCb(el.scrollTop / max);
      }
    });
  }

  setWysiwygMode(enabled: boolean): void {
    this.view.dispatch({
      effects: [
        this.liveCompartment.reconfigure(enabled ? wysiwygLivePreview : []),
        this.gutterCompartment.reconfigure(enabled ? [] : lineNumbers()),
      ],
    });
  }

  setReadOnly(readOnly: boolean): void {
    this.view.dispatch({
      effects: [
        this.readOnlyCompartment.reconfigure(EditorState.readOnly.of(readOnly)),
      ],
    });
  }

  getValue(): string {
    return this.view.state.doc.toString();
  }

  setValue(content: string): void {
    const current = this.getValue();
    if (current === content) return;
    this.view.dispatch({
      changes: { from: 0, to: current.length, insert: content },
      selection: { anchor: 0 },
    });
  }

  setScrollRatio(ratio: number): void {
    const el = this.view.scrollDOM;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 0) return;
    this.suppressScroll = true;
    el.scrollTop = ratio * max;
  }

  focus(): void {
    this.view.focus();
  }

  scrollToLine(lineNumber: number): void {
    const safeLine = Math.max(1, Math.min(lineNumber, this.view.state.doc.lines));
    const line = this.view.state.doc.line(safeLine);
    this.view.dispatch({
      selection: { anchor: line.from },
      scrollIntoView: true,
    });
    this.view.focus();
  }

  scrollToHeadingText(headingText: string): void {
    const target = headingText.trim();
    const doc = this.view.state.doc;
    for (let i = 1; i <= doc.lines; i++) {
      const m = doc.line(i).text.match(/^#{1,6}\s+(.+)$/);
      if (m && m[1].trim() === target) {
        this.scrollToLine(i);
        return;
      }
    }
  }

  wrapSelection(prefix: string, suffix = prefix, fallback = "文本"): void {
    const sel = this.view.state.selection.main;
    const selected = this.view.state.doc.sliceString(sel.from, sel.to) || fallback;
    const insert = `${prefix}${selected}${suffix}`;
    this.view.dispatch({
      changes: { from: sel.from, to: sel.to, insert },
      selection: {
        anchor: sel.from + prefix.length,
        head: sel.from + prefix.length + selected.length,
      },
    });
    this.view.focus();
  }

  prefixLine(prefix: string): void {
    const sel = this.view.state.selection.main;
    const line = this.view.state.doc.lineAt(sel.from);
    const existing = line.text;
    const next = existing.startsWith(prefix)
      ? existing.slice(prefix.length)
      : `${prefix}${existing}`;
    this.view.dispatch({
      changes: { from: line.from, to: line.to, insert: next },
      selection: { anchor: line.from + next.length },
    });
    this.view.focus();
  }

  insertBlock(block: string): void {
    const sel = this.view.state.selection.main;
    const prefix = sel.from > 0 ? "\n\n" : "";
    const insert = `${prefix}${block}\n`;
    this.view.dispatch({
      changes: { from: sel.from, to: sel.to, insert },
      selection: { anchor: sel.from + insert.length },
    });
    this.view.focus();
  }
}
