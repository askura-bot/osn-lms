"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import type { Editor, JSONContent } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { Placeholder } from "@tiptap/extension-placeholder";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import {
  BetweenHorizontalEnd,
  BetweenHorizontalStart,
  BetweenVerticalEnd,
  BetweenVerticalStart,
  Bold,
  CheckCircle2,
  Code,
  Columns3,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Quote,
  Redo2,
  Rows3,
  Sigma,
  SquareCode,
  Strikethrough,
  Table2,
  TableCellsMerge,
  TableCellsSplit,
  Trash2,
  Undo2,
} from "lucide-react";
import { MathBlock, MathInline } from "@/components/admin/tiptap-math";
import { buildPlainTextSlice, convertLatexInHtml } from "@/components/admin/latex-paste";
import { Alert } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import { compressImageBeforeUpload } from "@/utils/compressImage";

function normalizeContent(
  value: Record<string, unknown> | string | null | undefined,
): JSONContent | string {
  if (typeof value === "string") {
    return value.trim() ? value : { type: "doc", content: [{ type: "paragraph" }] };
  }
  if (value && typeof value === "object" && value.type === "doc") {
    return value as unknown as JSONContent;
  }
  return { type: "doc", content: [{ type: "paragraph" }] };
}

function extractImageFiles(data: DataTransfer | null): File[] {
  if (!data) {
    return [];
  }
  const files = data.files ? Array.from(data.files) : [];
  if (files.length > 0) {
    return files.filter((file) => file.type.startsWith("image/"));
  }
  if (!data.items) {
    return [];
  }
  const images: File[] = [];
  for (const item of Array.from(data.items)) {
    if (item.kind === "file" && item.type.startsWith("image/")) {
      const file = item.getAsFile();
      if (file) {
        images.push(file);
      }
    }
  }
  return images;
}

export interface TiptapFieldProps {
  initialContent: Record<string, unknown> | string | null | undefined;
  placeholder: string;
  ariaLabel: string;
  onChange: () => void;
  onHtmlChange?: (html: string) => void;
  onOpenFormula: () => void;
  onReady?: (editor: Editor | null) => void;
  compact?: boolean;
}

export default function TiptapField({
  initialContent,
  placeholder,
  ariaLabel,
  onChange,
  onHtmlChange,
  onOpenFormula,
  onReady,
  compact = false,
}: TiptapFieldProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const onChangeRef = useRef(onChange);
  const onHtmlChangeRef = useRef(onHtmlChange);
  const onReadyRef = useRef(onReady);
  const imageHandlerRef = useRef<(files: File[]) => Promise<void>>(async () => {});
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [latexNotice, setLatexNotice] = useState<string | null>(null);
  const latexNoticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
    onHtmlChangeRef.current = onHtmlChange;
    onReadyRef.current = onReady;
  }, [onChange, onHtmlChange, onReady]);

  useEffect(() => {
    return () => {
      if (latexNoticeTimerRef.current !== null) {
        window.clearTimeout(latexNoticeTimerRef.current);
        latexNoticeTimerRef.current = null;
      }
    };
  }, []);

  function notifyLatexConverted(count: number) {
    if (count <= 0) {
      return;
    }
    setLatexNotice(`${count} rumus LaTeX otomatis dikonversi`);
    if (latexNoticeTimerRef.current !== null) {
      window.clearTimeout(latexNoticeTimerRef.current);
    }
    latexNoticeTimerRef.current = window.setTimeout(() => {
      latexNoticeTimerRef.current = null;
      setLatexNotice(null);
    }, 4000);
  }

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        link: { openOnClick: false },
      }),
      Image.configure({ inline: false, allowBase64: false }),
      Table.configure({
        resizable: true,
        renderWrapper: true,
        allowTableNodeSelection: true,
      }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({ placeholder }),
      MathInline,
      MathBlock,
    ],
    [placeholder],
  );

  const editor = useEditor({
    extensions,
    content: normalizeContent(initialContent),
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: compact ? "tiptap-content tiptap-content-compact" : "tiptap-content",
        "aria-label": ariaLabel,
      },
      handlePaste: (_view, event) => {
        const files = extractImageFiles(event.clipboardData);
        if (files.length === 0) {
          return false;
        }
        event.preventDefault();
        void imageHandlerRef.current(files);
        return true;
      },
      transformPastedHTML: (html) => {
        const result = convertLatexInHtml(html);
        if (result.converted > 0) {
          notifyLatexConverted(result.converted);
        }
        return result.html;
      },
      clipboardTextParser: (text, $context, _plain, view) => {
        const result = buildPlainTextSlice(text, $context, view);
        if (result.converted > 0) {
          notifyLatexConverted(result.converted);
        }
        return result.slice;
      },
      handleDrop: (_view, event) => {
        const files = extractImageFiles(event.dataTransfer);
        if (files.length === 0) {
          return false;
        }
        event.preventDefault();
        void imageHandlerRef.current(files);
        return true;
      },
    },
  });

  useEffect(() => {
    editorRef.current = editor;
    onReadyRef.current?.(editor ?? null);
    return () => {
      onReadyRef.current?.(null);
    };
  }, [editor]);

  useEffect(() => {
    if (!editor) {
      return;
    }
    const handleUpdate = () => {
      onChangeRef.current();
      onHtmlChangeRef.current?.(editor.getHTML());
    };
    editor.on("update", handleUpdate);
    return () => {
      editor.off("update", handleUpdate);
    };
  }, [editor]);

  async function handleImageFiles(files: File[]) {
    if (files.length === 0) {
      return;
    }
    setUploadError(null);
    for (const file of files) {
      setUploadingCount((count) => count + 1);
      try {
        const compressed = await compressImageBeforeUpload(file, "lesson");
        const uploaded = await api.upload(compressed, "lesson-assets");
        const currentEditor = editorRef.current;
        if (currentEditor) {
          const baseName = file.name ? file.name.replace(/\.[^.]+$/, "") : "";
          currentEditor
            .chain()
            .focus()
            .setImage({ src: uploaded.url, alt: baseName || "Gambar materi" })
            .run();
        }
      } catch (error) {
        setUploadError(getErrorMessage(error));
      } finally {
        setUploadingCount((count) => Math.max(0, count - 1));
      }
    }
  }

  useEffect(() => {
    imageHandlerRef.current = handleImageFiles;
  });

  function handlePickImage() {
    fileInputRef.current?.click();
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).filter((file) =>
      file.type.startsWith("image/"),
    );
    event.target.value = "";
    if (files.length > 0) {
      setUploadError(null);
      void imageHandlerRef.current(files);
    }
  }

  return (
    <div className="rounded-xl border border-[color:var(--admin-input-border)] bg-[color:var(--admin-input-bg)] shadow-sm transition-[border-color,box-shadow] focus-within:border-[color:var(--admin-input-focus-border)] focus-within:ring-4 focus-within:ring-[color:var(--admin-input-focus-ring)]">
      <EditorToolbar
        editor={editor}
        uploadingCount={uploadingCount}
        onOpenFormula={onOpenFormula}
        onPickImage={handlePickImage}
      />
      {uploadingCount > 0 ? (
        <div className="flex items-center gap-2 border-b border-[color:var(--admin-accent-border)] bg-[color:var(--admin-accent-bg)] px-3 py-1.5 text-xs font-medium text-[color:var(--admin-accent-text)]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          Mengompres &amp; mengunggah gambar...
        </div>
      ) : null}
      {latexNotice ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 border-b border-[color:var(--admin-emerald-border)] bg-[color:var(--admin-emerald-bg)] px-3 py-1.5 text-xs font-medium text-[color:var(--admin-emerald-text)]"
        >
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {latexNotice}
        </div>
      ) : null}
      <EditorContent editor={editor} />
      {uploadError ? (
        <div className="border-t border-[color:var(--admin-divider)] p-3">
          <Alert tone="error">{uploadError}</Alert>
        </div>
      ) : null}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleFileInputChange}
      />
    </div>
  );
}

function ToolbarButton({
  label,
  active,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-35 ${
        active ? "admin-toolbar-btn-active" : "admin-toolbar-btn"
      }`}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <span className="mx-1 h-5 w-px bg-[color:var(--admin-border)]" aria-hidden="true" />;
}

function TableActionButton({
  label,
  title,
  disabled = false,
  danger = false,
  onClick,
  children,
}: {
  label: string;
  title: string;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-[11px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-35 ${
        danger
          ? "text-[color:var(--admin-danger-text)] hover:bg-[color:var(--admin-danger-bg)] hover:text-[color:var(--admin-danger-text-strong)]"
          : "text-[color:var(--admin-text-secondary)] hover:bg-[color:var(--admin-accent-bg)] hover:text-[color:var(--admin-accent-text)]"
      }`}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}

function TableContextBar({ editor, state }: { editor: Editor; state: { canMerge: boolean; canSplit: boolean } }) {
  function run(command: (current: Editor) => void) {
    command(editor);
  }

  return (
    <div
      role="toolbar"
      aria-label="Kontrol tabel"
      className="table-controls-scroll flex flex-nowrap items-center gap-1 overflow-x-auto border-t border-[color:var(--admin-border)] bg-[color:var(--admin-accent-bg-soft)] px-2 py-1.5"
    >
      <span className="mr-1 inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-1 text-[10px] font-bold uppercase tracking-wider text-[color:var(--admin-accent-text)]">
        <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
        Tabel
      </span>

      <div className="admin-toolbar-chip flex shrink-0 items-center gap-0.5 rounded-lg p-0.5">
        <span className="whitespace-nowrap px-1 text-[10px] font-semibold uppercase tracking-wider text-[color:var(--admin-faint)]">
          Baris
        </span>
        <TableActionButton
          label="+ Atas"
          title="Tambah baris di atas"
          onClick={() => run((current) => current.chain().focus().addRowBefore().run())}
        >
          <BetweenHorizontalStart className="h-3.5 w-3.5" aria-hidden="true" />
        </TableActionButton>
        <TableActionButton
          label="+ Bawah"
          title="Tambah baris di bawah"
          onClick={() => run((current) => current.chain().focus().addRowAfter().run())}
        >
          <BetweenHorizontalEnd className="h-3.5 w-3.5" aria-hidden="true" />
        </TableActionButton>
        <TableActionButton
          label="Hapus"
          title="Hapus baris"
          onClick={() => run((current) => current.chain().focus().deleteRow().run())}
        >
          <Rows3 className="h-3.5 w-3.5" aria-hidden="true" />
        </TableActionButton>
      </div>

      <div className="admin-toolbar-chip flex shrink-0 items-center gap-0.5 rounded-lg p-0.5">
        <span className="whitespace-nowrap px-1 text-[10px] font-semibold uppercase tracking-wider text-[color:var(--admin-faint)]">
          Kolom
        </span>
        <TableActionButton
          label="+ Kiri"
          title="Tambah kolom di kiri"
          onClick={() => run((current) => current.chain().focus().addColumnBefore().run())}
        >
          <BetweenVerticalStart className="h-3.5 w-3.5" aria-hidden="true" />
        </TableActionButton>
        <TableActionButton
          label="+ Kanan"
          title="Tambah kolom di kanan"
          onClick={() => run((current) => current.chain().focus().addColumnAfter().run())}
        >
          <BetweenVerticalEnd className="h-3.5 w-3.5" aria-hidden="true" />
        </TableActionButton>
        <TableActionButton
          label="Hapus"
          title="Hapus kolom"
          onClick={() => run((current) => current.chain().focus().deleteColumn().run())}
        >
          <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
        </TableActionButton>
      </div>

      <div className="admin-toolbar-chip flex shrink-0 items-center gap-0.5 rounded-lg p-0.5">
        <TableActionButton
          label="Gabung"
          title="Gabung sel terpilih"
          disabled={!state.canMerge}
          onClick={() => run((current) => current.chain().focus().mergeCells().run())}
        >
          <TableCellsMerge className="h-3.5 w-3.5" aria-hidden="true" />
        </TableActionButton>
        <TableActionButton
          label="Pisah"
          title="Pisah sel"
          disabled={!state.canSplit}
          onClick={() => run((current) => current.chain().focus().splitCell().run())}
        >
          <TableCellsSplit className="h-3.5 w-3.5" aria-hidden="true" />
        </TableActionButton>
        <TableActionButton
          label="Hapus Tabel"
          title="Hapus tabel"
          danger
          onClick={() => run((current) => current.chain().focus().deleteTable().run())}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </TableActionButton>
      </div>
    </div>
  );
}

function EditorToolbar({
  editor,
  uploadingCount,
  onOpenFormula,
  onPickImage,
}: {
  editor: Editor | null;
  uploadingCount: number;
  onOpenFormula: () => void;
  onPickImage: () => void;
}) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current ? current.isActive("bold") : false,
      italic: current ? current.isActive("italic") : false,
      strike: current ? current.isActive("strike") : false,
      code: current ? current.isActive("code") : false,
      heading2: current ? current.isActive("heading", { level: 2 }) : false,
      heading3: current ? current.isActive("heading", { level: 3 }) : false,
      bulletList: current ? current.isActive("bulletList") : false,
      orderedList: current ? current.isActive("orderedList") : false,
      blockquote: current ? current.isActive("blockquote") : false,
      codeBlock: current ? current.isActive("codeBlock") : false,
      canUndo: current ? current.can().undo() : false,
      canRedo: current ? current.can().redo() : false,
      inTable: current ? current.isActive("table") : false,
      canMerge: current ? current.can().mergeCells() : false,
      canSplit: current ? current.can().splitCell() : false,
    }),
  });

  const active = state ?? {
    bold: false,
    italic: false,
    strike: false,
    code: false,
    heading2: false,
    heading3: false,
    bulletList: false,
    orderedList: false,
    blockquote: false,
    codeBlock: false,
    canUndo: false,
    canRedo: false,
    inTable: false,
    canMerge: false,
    canSplit: false,
  };

  function run(command: (current: Editor) => void) {
    if (!editor) {
      return;
    }
    command(editor);
  }

  const disabled = !editor;

  return (
    <div className="admin-toolbar sticky top-[var(--admin-sticky-offset)] z-10 rounded-t-xl border-b">
      <div className="admin-toolbar-row flex flex-wrap items-center gap-0.5 px-2 py-1.5">
      <ToolbarButton
        label="Urungkan"
        disabled={disabled || !active.canUndo}
        onClick={() => run((current) => current.chain().focus().undo().run())}
      >
        <Undo2 className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Ulangi"
        disabled={disabled || !active.canRedo}
        onClick={() => run((current) => current.chain().focus().redo().run())}
      >
        <Redo2 className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarDivider />
      <ToolbarButton
        label="Tebal"
        active={active.bold}
        disabled={disabled}
        onClick={() => run((current) => current.chain().focus().toggleBold().run())}
      >
        <Bold className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Miring"
        active={active.italic}
        disabled={disabled}
        onClick={() => run((current) => current.chain().focus().toggleItalic().run())}
      >
        <Italic className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Coret"
        active={active.strike}
        disabled={disabled}
        onClick={() => run((current) => current.chain().focus().toggleStrike().run())}
      >
        <Strikethrough className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Kode inline"
        active={active.code}
        disabled={disabled}
        onClick={() => run((current) => current.chain().focus().toggleCode().run())}
      >
        <Code className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarDivider />
      <ToolbarButton
        label="Judul Tingkat 2"
        active={active.heading2}
        disabled={disabled}
        onClick={() =>
          run((current) => current.chain().focus().toggleHeading({ level: 2 }).run())
        }
      >
        <Heading2 className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Judul Tingkat 3"
        active={active.heading3}
        disabled={disabled}
        onClick={() =>
          run((current) => current.chain().focus().toggleHeading({ level: 3 }).run())
        }
      >
        <Heading3 className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Daftar poin"
        active={active.bulletList}
        disabled={disabled}
        onClick={() => run((current) => current.chain().focus().toggleBulletList().run())}
      >
        <List className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Daftar bernomor"
        active={active.orderedList}
        disabled={disabled}
        onClick={() => run((current) => current.chain().focus().toggleOrderedList().run())}
      >
        <ListOrdered className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Kutipan"
        active={active.blockquote}
        disabled={disabled}
        onClick={() => run((current) => current.chain().focus().toggleBlockquote().run())}
      >
        <Quote className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Blok kode"
        active={active.codeBlock}
        disabled={disabled}
        onClick={() => run((current) => current.chain().focus().toggleCodeBlock().run())}
      >
        <SquareCode className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        label="Garis pemisah"
        disabled={disabled}
        onClick={() => run((current) => current.chain().focus().setHorizontalRule().run())}
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarDivider />
      <ToolbarButton
        label="Sisipkan tabel 3×3 dengan baris header"
        disabled={disabled}
        onClick={() =>
          run((current) =>
            current
              .chain()
              .focus()
              .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
              .run(),
          )
        }
      >
        <Table2 className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>

      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        {uploadingCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 px-1 text-[11px] font-medium text-[color:var(--admin-accent-text)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Mengunggah
          </span>
        ) : null}
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={onPickImage}
          disabled={disabled}
          title="Sisipkan gambar (klik tombol, drag & drop, atau paste screenshot)"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[color:var(--admin-surface)] px-2.5 text-xs font-semibold text-[color:var(--admin-text-secondary)] ring-1 ring-[color:var(--admin-border-soft)] transition-colors hover:bg-[color:var(--admin-accent-bg)] hover:text-[color:var(--admin-accent-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
          Gambar
        </button>
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={onOpenFormula}
          disabled={disabled}
          title="Sisipkan rumus matematika"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[color:var(--admin-surface)] px-2.5 text-xs font-semibold text-[color:var(--admin-text-secondary)] ring-1 ring-[color:var(--admin-border-soft)] transition-colors hover:bg-[color:var(--admin-accent-bg)] hover:text-[color:var(--admin-accent-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Sigma className="h-3.5 w-3.5" aria-hidden="true" />
          Rumus
        </button>
      </div>
      </div>
      {editor && active.inTable ? (
        <TableContextBar editor={editor} state={{ canMerge: active.canMerge, canSplit: active.canSplit }} />
      ) : null}
    </div>
  );
}
