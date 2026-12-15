"use client";

import { useEffect, useRef, useState } from "react";
import { Sigma } from "lucide-react";
import "mathlive";
import "mathlive/static.css";
import type { MathfieldElement } from "mathlive";
import Modal from "@/components/modal";
import { renderMathToHtml } from "@/components/admin/tiptap-math";
import { Alert, Button, labelClass } from "@/components/ui";

type FormulaMode = "inline" | "block";

export interface MathFormulaPopupProps {
  onClose: () => void;
  onInsert: (latex: string, displayMode: boolean) => void;
}

export default function MathFormulaPopup({ onClose, onInsert }: MathFormulaPopupProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fieldRef = useRef<MathfieldElement | null>(null);
  const [fieldValue, setFieldValue] = useState("");
  const [displayMode, setDisplayMode] = useState<FormulaMode>("inline");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    if (window.MathfieldElement) {
      window.MathfieldElement.fontsDirectory = "/mathlive/fonts";
    }

    const field = document.createElement("math-field") as MathfieldElement;
    field.setAttribute("aria-label", "Editor rumus matematika");
    field.setAttribute("placeholder", "\\frac{a}{b}");
    field.style.display = "block";
    field.style.width = "100%";
    field.style.minHeight = "4.5rem";
    field.style.fontSize = "1.3rem";
    field.style.padding = "0.25rem 0";
    field.style.border = "none";
    field.style.outline = "none";
    field.style.background = "transparent";
    field.style.color = "#0f172a";

    const handleInput = () => {
      setFieldValue(field.getValue("latex"));
      setError(null);
    };

    field.addEventListener("input", handleInput);
    container.appendChild(field);
    fieldRef.current = field;

    const focusTimer = window.setTimeout(() => {
      field.focus();
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      field.removeEventListener("input", handleInput);
      field.remove();
      fieldRef.current = null;
    };
  }, []);

  function handleInsert() {
    const latex = (fieldRef.current?.getValue("latex") ?? fieldValue).trim();
    if (!latex) {
      setError("Ekspresi rumus belum diisi. Tulis rumus terlebih dahulu.");
      return;
    }
    onInsert(latex, displayMode === "block");
  }

  const trimmedPreview = fieldValue.trim();

  return (
    <Modal
      open
      onClose={onClose}
      title="Sisipkan Rumus Matematika"
      description="Susun ekspresi LaTeX dengan MathLive. Rumus akan dirender menjadi HTML KaTeX statis saat disisipkan dan disimpan."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={handleInsert} disabled={!trimmedPreview}>
            <Sigma className="h-4 w-4" aria-hidden="true" />
            Sisipkan Rumus
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="error">{error}</Alert> : null}

        <div>
          <span className={labelClass}>Jenis Rumus</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={displayMode === "inline"}
              onClick={() => setDisplayMode("inline")}
              className={`rounded-xl border px-3 py-2 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                displayMode === "inline"
                  ? "border-indigo-300 bg-indigo-50 text-indigo-800 ring-1 ring-indigo-200"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <span className="block text-xs font-semibold">Inline</span>
              <span className="mt-0.5 block text-[11px] leading-4 opacity-80">
                Rumus berada dalam baris teks.
              </span>
            </button>
            <button
              type="button"
              aria-pressed={displayMode === "block"}
              onClick={() => setDisplayMode("block")}
              className={`rounded-xl border px-3 py-2 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                displayMode === "block"
                  ? "border-indigo-300 bg-indigo-50 text-indigo-800 ring-1 ring-indigo-200"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <span className="block text-xs font-semibold">Blok</span>
              <span className="mt-0.5 block text-[11px] leading-4 opacity-80">
                Rumus tampil di baris tersendiri.
              </span>
            </button>
          </div>
        </div>

        <div>
          <span className={labelClass}>Ekspresi Matematika</span>
          <div
            ref={containerRef}
            className="min-h-28 rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition focus-within:border-indigo-500 focus-within:ring-4 focus-within:ring-indigo-500/10"
          />
          <p className="mt-1.5 text-xs leading-5 text-slate-500">
            Ketik LaTeX langsung (contoh: <code>\frac{"{a}{b}"}</code> atau{" "}
            <code>x^2 + y^2</code>) atau gunakan tombol keyboard matematika pada kolom input.
          </p>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Pratinjau KaTeX Statis
          </p>
          <div className="mt-2 overflow-x-auto text-slate-900">
            {trimmedPreview ? (
              <div
                className={displayMode === "block" ? "text-center" : "inline-block"}
                dangerouslySetInnerHTML={{
                  __html: renderMathToHtml(trimmedPreview, displayMode === "block"),
                }}
              />
            ) : (
              <p className="text-xs text-slate-400">Pratinjau rumus akan muncul di sini.</p>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
