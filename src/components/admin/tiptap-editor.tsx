"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import type { Editor, JSONContent } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { Placeholder } from "@tiptap/extension-placeholder";
import {
  Bold,
  Code,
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
  Sigma,
  SquareCode,
  Strikethrough,
  Undo2,
} from "lucide-react";
import { MathBlock, MathInline } from "@/components/admin/tiptap-math";
import { Alert } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import { compressImageBeforeUpload } from "@/utils/compressImage";

function normalizeDoc(value: Record<string, unknown> | null | undefined): JSONContent {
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
  initialContent: Record<string, unknown> | null | undefined;
  placeholder: string;
  ariaLabel: string;
  onChange: () => void;
  onOpenFormula: () => void;
  onReady?: (editor: Editor | null) => void;
}

export default function TiptapField({
  initialContent,
  placeholder,
  ariaLabel,
  onChange,
  onOpenFormula,
  onReady,
}: TiptapFieldProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const onChangeRef = useRef(onChange);
  const onReadyRef = useRef(onReady);
  const imageHandlerRef = useRef<(files: File[]) => Promise<void>>(async () => {});
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
    onReadyRef.current = onReady;
  }, [onChange, onReady]);

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        link: { openOnClick: false },
      }),
      Image.configure({ inline: false, allowBase64: false }),
      Placeholder.configure({ placeholder }),
      MathInline,
      MathBlock,
    ],
    [placeholder],
  );

  const editor = useEditor({
    extensions,
    content: normalizeDoc(initialContent),
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "tiptap-content",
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
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition focus-within:border-indigo-300 focus-within:ring-4 focus-within:ring-indigo-500/10">
      <EditorToolbar
        editor={editor}
        uploadingCount={uploadingCount}
        onOpenFormula={onOpenFormula}
        onPickImage={handlePickImage}
      />
      {uploadingCount > 0 ? (
        <div className="flex items-center gap-2 border-b border-indigo-100 bg-indigo-50/70 px-3 py-1.5 text-xs font-medium text-indigo-700">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          Mengompres &amp; mengunggah gambar...
        </div>
      ) : null}
      <EditorContent editor={editor} />
      {uploadError ? (
        <div className="border-t border-slate-100 p-3">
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
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-35 ${
        active
          ? "bg-indigo-100 text-indigo-700"
          : "text-slate-500 hover:bg-white hover:text-slate-800"
      }`}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />;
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
  };

  function run(command: (current: Editor) => void) {
    if (!editor) {
      return;
    }
    command(editor);
  }

  const disabled = !editor;

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-100 bg-slate-50/80 px-2 py-1.5">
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

      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        {uploadingCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 px-1 text-[11px] font-medium text-indigo-600">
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
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-2.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-40"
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
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-2.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Sigma className="h-3.5 w-3.5" aria-hidden="true" />
          Rumus
        </button>
      </div>
    </div>
  );
}
