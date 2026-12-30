"use client";

import { Extension, type Editor, type Range } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { Table } from "@tiptap/extension-table";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TableRow from "@tiptap/extension-table-row";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { Markdown } from "@tiptap/markdown";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { PlaceCard, promotePlaceCards } from "@/components/place-card";

type SlashItem = {
  title: string;
  hint: string;
  keywords: string;
  command: (props: { editor: Editor; range: Range }) => void;
};

const slashItems: SlashItem[] = [
  { title: "Текст", hint: "Обычный абзац", keywords: "text paragraph", command: ({ editor, range }) => editor.chain().focus().deleteRange(range).setParagraph().run() },
  { title: "Заголовок 1", hint: "Крупный заголовок", keywords: "h1 heading", command: ({ editor, range }) => editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run() },
  { title: "Заголовок 2", hint: "Средний заголовок", keywords: "h2 heading", command: ({ editor, range }) => editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run() },
  { title: "Заголовок 3", hint: "Небольшой заголовок", keywords: "h3 heading", command: ({ editor, range }) => editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run() },
  { title: "Маркированный список", hint: "Список с точками", keywords: "bullet ul list", command: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleBulletList().run() },
  { title: "Нумерованный список", hint: "Список с номерами", keywords: "ol numbered list", command: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleOrderedList().run() },
  { title: "Чеклист", hint: "Пункты с галочками", keywords: "todo task checklist", command: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleTaskList().run() },
  {
    title: "Таблица",
    hint: "Сетка с заголовком",
    keywords: "table grid",
    command: ({ editor, range }) => editor.chain().focus().deleteRange(range).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  { title: "Цитата", hint: "Выделенный абзац", keywords: "quote blockquote", command: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleBlockquote().run() },
  { title: "Разделитель", hint: "Горизонтальная линия", keywords: "hr divider", command: ({ editor, range }) => editor.chain().focus().deleteRange(range).setHorizontalRule().run() },
];

function filterItems(query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return slashItems;
  return slashItems.filter((item) => `${item.title} ${item.keywords} ${item.hint}`.toLowerCase().includes(needle));
}

const SlashCommands = Extension.create({
  name: "slashCommands",
  addOptions() {
    return {
      suggestion: {
        char: "/",
        startOfLine: false,
        allowedPrefixes: null,
        command: ({ editor, range, props }: { editor: Editor; range: Range; props: SlashItem }) => {
          props.command({ editor, range });
        },
      },
    };
  },
  addProseMirrorPlugins() {
    return [Suggestion({ editor: this.editor, ...this.options.suggestion })];
  },
});

type SlashHandle = {
  onStart: (props: SuggestionProps<SlashItem, SlashItem>) => void;
  onUpdate: (props: SuggestionProps<SlashItem, SlashItem>) => void;
  onKeyDown: (props: { event: KeyboardEvent }) => boolean;
  onExit: () => void;
};

const SlashMenu = forwardRef<SlashHandle>(function SlashMenu(_, ref) {
  const [state, setState] = useState<{ props: SuggestionProps<SlashItem, SlashItem>; index: number } | null>(null);
  const indexRef = useRef(0);

  useImperativeHandle(ref, () => ({
    onStart(props) {
      indexRef.current = 0;
      setState({ props, index: 0 });
    },
    onUpdate(props) {
      const index = Math.min(indexRef.current, Math.max(props.items.length - 1, 0));
      indexRef.current = index;
      setState({ props, index });
    },
    onKeyDown({ event }) {
      if (!state?.props.items.length) return false;
      if (event.key === "ArrowDown") {
        indexRef.current = (indexRef.current + 1) % state.props.items.length;
        setState({ props: state.props, index: indexRef.current });
        return true;
      }
      if (event.key === "ArrowUp") {
        indexRef.current = (indexRef.current - 1 + state.props.items.length) % state.props.items.length;
        setState({ props: state.props, index: indexRef.current });
        return true;
      }
      if (event.key === "Enter") {
        const item = state.props.items[indexRef.current];
        if (item) state.props.command(item);
        return true;
      }
      return false;
    },
    onExit() {
      setState(null);
    },
  }));

  if (!state || state.props.items.length === 0) return null;
  const rect = state.props.clientRect?.();
  if (!rect) return null;
  const menuHeight = 320;
  const top = rect.bottom + 8 + menuHeight > window.innerHeight ? Math.max(8, rect.top - menuHeight - 8) : rect.bottom + 8;

  return (
    <div className="fixed z-50 w-72 overflow-auto rounded-lg border border-stone-200 bg-white py-1 shadow-lg" style={{ top, left: rect.left, maxHeight: menuHeight }}>
      {state.props.items.map((item, index) => (
        <button
          key={item.title}
          type="button"
          onMouseDown={(event) => {
            event.preventDefault();
            state.props.command(item);
          }}
          className={`flex w-full flex-col px-3 py-1.5 text-left ${index === state.index ? "bg-stone-100" : "hover:bg-stone-50"}`}
        >
          <span className="text-sm">{item.title}</span>
          <span className="text-xs text-stone-500">{item.hint}</span>
        </button>
      ))}
    </div>
  );
});

export function DescriptionEditor({ taskId, markdown, editable = true }: { taskId: string; markdown: string; editable?: boolean }) {
  const slashRef = useRef<SlashHandle>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const savedRef = useRef(markdown);
  const readyRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const timerRef = useRef<number | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    editable,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Image.configure({ inline: true, allowBase64: false }),
      Link.configure({ openOnClick: false, autolink: true }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: editable ? "Наведите на блок и правьте его. Нажмите / , чтобы вставить элемент" : "" }),
      PlaceCard,
      Markdown.configure({ markedOptions: { gfm: true } }),
      SlashCommands.configure({
        suggestion: {
          items: ({ query }: { query: string }) => filterItems(query),
          render: () => ({
            onStart: (props: SuggestionProps<SlashItem, SlashItem>) => slashRef.current?.onStart(props),
            onUpdate: (props: SuggestionProps<SlashItem, SlashItem>) => slashRef.current?.onUpdate(props),
            onKeyDown: (props: { event: KeyboardEvent }) => slashRef.current?.onKeyDown(props) ?? false,
            onExit: () => slashRef.current?.onExit(),
          }),
        },
      }),
    ],
    content: markdown,
    contentType: "markdown",
    editorProps: {
      attributes: { class: "doc-editor outline-none" },
    },
    onCreate: ({ editor: current }) => {
      promotePlaceCards(current);
      const adopt = () => {
        savedRef.current = current.getMarkdown();
      };
      adopt();
      window.setTimeout(() => {
        if (timerRef.current) window.clearTimeout(timerRef.current);
        adopt();
        readyRef.current = true;
        setReady(true);
      }, 50);
    },
    onUpdate: ({ editor: current }) => {
      if (!readyRef.current) return;
      const next = current.getMarkdown();
      if (next === savedRef.current) return;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(async () => {
        const response = await fetch(`/api/tasks/${taskId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ markdownDescription: next }),
        });
        if (!response.ok) setError("Не удалось сохранить описание");
        else {
          savedRef.current = next;
          setError("");
        }
      }, 500);
    },
  });

  const [pageMenu, setPageMenu] = useState<{ query: string; index: number; top: number; left: number } | null>(null);
  const pageMenuRef = useRef(pageMenu);
  pageMenuRef.current = pageMenu;

  useEffect(() => {
    if (!editor || !editable) return;
    const onKey = (event: KeyboardEvent) => {
      const menu = pageMenuRef.current;
      if (menu) {
        const items = filterItems(menu.query);
        if (event.key === "Escape") {
          setPageMenu(null);
          event.preventDefault();
          return;
        }
        if (event.key === "ArrowDown" && items.length) {
          setPageMenu({ ...menu, index: (menu.index + 1) % items.length });
          event.preventDefault();
          return;
        }
        if (event.key === "ArrowUp" && items.length) {
          setPageMenu({ ...menu, index: (menu.index - 1 + items.length) % items.length });
          event.preventDefault();
          return;
        }
        if (event.key === "Enter" && items[menu.index]) {
          const item = items[menu.index];
          editor.chain().focus("end").insertContent({ type: "paragraph" }).run();
          const at = editor.state.selection.from;
          item.command({ editor, range: { from: at, to: at } });
          setPageMenu(null);
          event.preventDefault();
          return;
        }
        if (event.key === "Backspace") {
          setPageMenu({ ...menu, query: menu.query.slice(0, -1), index: 0 });
          event.preventDefault();
          return;
        }
        if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
          setPageMenu({ ...menu, query: menu.query + event.key, index: 0 });
          event.preventDefault();
        }
        return;
      }
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      event.preventDefault();
      const rect = boxRef.current?.getBoundingClientRect();
      setPageMenu({ query: "", index: 0, top: rect ? rect.top + 8 : 120, left: rect ? rect.left : 80 });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editor, editable]);

  useEffect(() => {
    if (!editor || !ready) return;
    if (editor.isFocused) return;
    const current = editor.getMarkdown();
    if (markdown === current) {
      savedRef.current = current;
      return;
    }
    editor.commands.setContent(markdown, { emitUpdate: false, contentType: "markdown" });
    savedRef.current = editor.getMarkdown();
  }, [editor, markdown, ready]);

  useEffect(() => {
    function flush() {
      if (!editor || !readyRef.current) return;
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const next = editor.getMarkdown();
      if (next === savedRef.current) return;
      savedRef.current = next;
      void fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markdownDescription: next }),
        keepalive: true,
      });
    }
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [editor, taskId]);

  const pageItems = pageMenu ? filterItems(pageMenu.query) : [];

  return (
    <div ref={boxRef} className="mt-4">
      <EditorContent editor={editor} />
      <SlashMenu ref={slashRef} />
      {pageMenu ? (
        <div className="fixed z-50 w-72 overflow-auto rounded-lg border border-stone-200 bg-white py-1 shadow-lg" style={{ top: pageMenu.top, left: pageMenu.left, maxHeight: 320 }}>
          {pageItems.length === 0 ? (
            <p className="px-3 py-2 text-sm text-stone-500">Ничего не нашлось</p>
          ) : (
            pageItems.map((item, index) => (
              <button
                key={item.title}
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  if (!editor) return;
                  editor.chain().focus("end").insertContent({ type: "paragraph" }).run();
                  const at = editor.state.selection.from;
                  item.command({ editor, range: { from: at, to: at } });
                  setPageMenu(null);
                }}
                className={`flex w-full flex-col px-3 py-1.5 text-left ${index === pageMenu.index ? "bg-stone-100" : "hover:bg-stone-50"}`}
              >
                <span className="text-sm">{item.title}</span>
                <span className="text-xs text-stone-500">{item.hint}</span>
              </button>
            ))
          )}
        </div>
      ) : null}
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
