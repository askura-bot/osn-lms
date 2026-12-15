"use client";

import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import type { Editor } from "@tiptap/core";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CircleAlert,
  CloudUpload,
  Loader2,
  Plus,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import { AdminNotice, type AdminNoticeData } from "@/components/admin/notice";
import { tiptapJsonToHtml } from "@/components/admin/tiptap-html";
import TiptapField from "@/components/admin/tiptap-editor";
import { Alert, Button, inputClass } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { Lesson, LessonAutosaveInput, LessonUpdateInput } from "@/lib/types";

const MathFormulaPopup = dynamic(() => import("@/components/admin/math-formula-popup"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30">
      <div className="flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-medium text-slate-600 shadow-xl">
        <Loader2 className="h-4 w-4 animate-spin text-indigo-600" aria-hidden="true" />
        Memuat editor rumus...
      </div>
    </div>
  ),
});

const AUTOSAVE_DEBOUNCE_MS = 3000;
const MAX_HINTS = 50;
const MAX_HINT_LENGTH = 5000;
const MAX_ANSWER_KEY_LENGTH = 100;
const MAX_TITLE_LENGTH = 200;

type EditorKey = "content" | "problem" | "explanation";
type SaveState = "idle" | "pending" | "saving" | "saved" | "error";

const hintTextareaClass =
  "block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm leading-6 text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";

function formatAnswerKey(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase();
}

function formatClock(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) {
    return "--:--";
  }
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function parseDate(value: string): Date | null {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export default function LessonEditor({ lesson }: { lesson: Lesson }) {
  const queryClient = useQueryClient();
  const initialPublished = lesson.status === "published";

  const [isPublished, setIsPublished] = useState(initialPublished);
  const [title, setTitle] = useState(lesson.title);
  const [answerKey, setAnswerKey] = useState(() => formatAnswerKey(lesson.answer_key ?? ""));
  const [hints, setHints] = useState<string[]>(() => {
    const sorted = [...(lesson.hints ?? [])].sort((a, b) => a.hint_order - b.hint_order);
    return sorted.map((hint) => hint.hint_text);
  });
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(() =>
    parseDate(lesson.updated_at),
  );
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [notice, setNotice] = useState<AdminNoticeData | null>(null);
  const [formulaTarget, setFormulaTarget] = useState<EditorKey | null>(null);

  const editorsRef = useRef<Record<EditorKey, Editor | null>>({
    content: null,
    problem: null,
    explanation: null,
  });

  const isPublishedRef = useRef(initialPublished);
  const titleRef = useRef(title);
  const answerKeyRef = useRef(answerKey);
  const hintsRef = useRef(hints);

  useEffect(() => {
    isPublishedRef.current = isPublished;
    titleRef.current = title;
    answerKeyRef.current = answerKey;
    hintsRef.current = hints;
  }, [isPublished, title, answerKey, hints]);

  const versionRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const savingRef = useRef(false);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  function clearAutosaveTimer() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function scheduleAutosave() {
    if (isPublishedRef.current) {
      return;
    }
    clearAutosaveTimer();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void runAutosave();
    }, AUTOSAVE_DEBOUNCE_MS);
  }

  function markChanged() {
    versionRef.current += 1;
    if (isPublishedRef.current) {
      setSaveState("pending");
      setSaveError(null);
      return;
    }
    setSaveState((current) => (current === "saving" ? current : "pending"));
    setSaveError(null);
    scheduleAutosave();
  }

  function buildContentPayload() {
    const contentEditor = editorsRef.current.content;
    const problemEditor = editorsRef.current.problem;
    const explanationEditor = editorsRef.current.explanation;

    const contentJson = contentEditor
      ? (contentEditor.getJSON() as unknown as Record<string, unknown>)
      : {};
    const problemJson = problemEditor
      ? (problemEditor.getJSON() as unknown as Record<string, unknown>)
      : {};
    const explanationJson = explanationEditor
      ? (explanationEditor.getJSON() as unknown as Record<string, unknown>)
      : {};

    return {
      content_json: contentJson,
      content_html: tiptapJsonToHtml(contentJson),
      problem_json: problemJson,
      problem_html: tiptapJsonToHtml(problemJson),
      explanation_json: explanationJson,
      explanation_html: tiptapJsonToHtml(explanationJson),
    };
  }

  function buildAutosavePayload(): LessonAutosaveInput {
    return {
      title: titleRef.current.trim(),
      ...buildContentPayload(),
      answer_key: formatAnswerKey(answerKeyRef.current),
      hints: hintsRef.current.map((hint) => hint.trim()).filter((hint) => hint.length > 0),
    };
  }

  async function runAutosave() {
    if (isPublishedRef.current || savingRef.current) {
      return;
    }
    const trimmedTitle = titleRef.current.trim();
    if (!trimmedTitle) {
      setSaveState("error");
      setSaveError("Judul materi wajib diisi sebelum auto-save.");
      return;
    }

    const version = versionRef.current;
    const payload = buildAutosavePayload();
    savingRef.current = true;
    setSaveState("saving");
    setSaveError(null);

    const request = (async () => {
      try {
        await api.admin.autosaveLesson(lesson.id, payload);
        if (!mountedRef.current) {
          return;
        }
        if (versionRef.current === version) {
          setLastSavedAt(new Date());
          setSaveState("saved");
        } else {
          setSaveState("pending");
          scheduleAutosave();
        }
      } catch (error) {
        if (!mountedRef.current) {
          return;
        }
        if (versionRef.current !== version) {
          setSaveState("pending");
          scheduleAutosave();
        } else {
          setSaveState("error");
          setSaveError(getErrorMessage(error));
        }
      } finally {
        savingRef.current = false;
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = request;
    await request;
  }

  function validateBeforeSave() {
    const trimmedTitle = titleRef.current.trim();
    if (!trimmedTitle) {
      setPageError("Judul materi wajib diisi.");
      return null;
    }
    if (Array.from(trimmedTitle).length > MAX_TITLE_LENGTH) {
      setPageError("Judul materi maksimal 200 karakter.");
      return null;
    }

    const problemEditor = editorsRef.current.problem;
    if (!problemEditor || problemEditor.isEmpty) {
      setPageError("Soal latihan wajib diisi sebelum materi dipublikasikan.");
      return null;
    }

    const normalizedAnswerKey = formatAnswerKey(answerKeyRef.current);
    if (!normalizedAnswerKey) {
      setPageError("Kunci jawaban OSN wajib diisi.");
      return null;
    }
    if (Array.from(normalizedAnswerKey).length > MAX_ANSWER_KEY_LENGTH) {
      setPageError("Kunci jawaban maksimal 100 karakter.");
      return null;
    }

    const trimmedHints = hintsRef.current.map((hint) => hint.trim());
    const emptyHintIndex = trimmedHints.findIndex((hint) => hint.length === 0);
    if (emptyHintIndex >= 0) {
      setPageError(
        `Petunjuk ke-${emptyHintIndex + 1} tidak boleh kosong. Hapus atau isi petunjuk tersebut.`,
      );
      return null;
    }
    if (trimmedHints.length > MAX_HINTS) {
      setPageError(`Maksimal ${MAX_HINTS} petunjuk per materi.`);
      return null;
    }

    return { title: trimmedTitle, answerKey: normalizedAnswerKey, hints: trimmedHints };
  }

  async function handlePrimaryAction() {
    if (publishing) {
      return;
    }
    setNotice(null);
    setPageError(null);
    const firstCheck = validateBeforeSave();
    if (!firstCheck) {
      return;
    }
    const wasPublished = isPublishedRef.current;

    clearAutosaveTimer();
    setPublishing(true);
    try {
      if (inFlightRef.current) {
        try {
          await inFlightRef.current;
        } catch {
          // Auto-save already reports its own error; publish can still proceed.
        }
      }
      const validated = validateBeforeSave();
      if (!validated) {
        return;
      }

      const version = versionRef.current;
      const payload: LessonUpdateInput = {
        title: validated.title,
        status: "published",
        ...buildContentPayload(),
        answer_key: validated.answerKey,
        hints: validated.hints,
      };

      await api.admin.updateLesson(lesson.id, payload);
      if (!mountedRef.current) {
        return;
      }

      isPublishedRef.current = true;
      setIsPublished(true);
      setLastSavedAt(new Date());
      setSaveError(null);
      if (versionRef.current === version) {
        setSaveState("saved");
      } else {
        setSaveState("pending");
      }
      setNotice({
        tone: "success",
        text: wasPublished
          ? "Perubahan materi berhasil disimpan."
          : "Materi berhasil dipublikasikan dan kini dapat diakses siswa.",
      });
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
    } catch (error) {
      if (!mountedRef.current) {
        return;
      }
      setPageError(getErrorMessage(error));
      if (!isPublishedRef.current) {
        setSaveState("pending");
        scheduleAutosave();
      }
    } finally {
      if (mountedRef.current) {
        setPublishing(false);
      }
    }
  }

  function handleAnswerKeyChange(event: ChangeEvent<HTMLInputElement>) {
    const formatted = formatAnswerKey(event.target.value);
    event.target.value = formatted;
    setAnswerKey(formatted);
    if (formatted !== answerKeyRef.current) {
      markChanged();
    }
  }

  function addHint() {
    if (hints.length >= MAX_HINTS) {
      return;
    }
    setHints((previous) => [...previous, ""]);
    markChanged();
  }

  function updateHint(index: number, value: string) {
    setHints((previous) => previous.map((hint, hintIndex) => (hintIndex === index ? value : hint)));
    markChanged();
  }

  function removeHint(index: number) {
    setHints((previous) => previous.filter((_, hintIndex) => hintIndex !== index));
    markChanged();
  }

  function moveHint(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= hints.length) {
      return;
    }
    setHints((previous) => {
      const next = [...previous];
      const current = next[index];
      next[index] = next[target];
      next[target] = current;
      return next;
    });
    markChanged();
  }

  function handleInsertFormula(latex: string, displayMode: boolean) {
    if (!formulaTarget) {
      return;
    }
    const targetEditor = editorsRef.current[formulaTarget];
    if (targetEditor) {
      targetEditor
        .chain()
        .focus()
        .insertContent({
          type: displayMode ? "mathBlock" : "mathInline",
          attrs: { latex },
        })
        .run();
    }
    setFormulaTarget(null);
  }

  function handleEditorReady(key: EditorKey, editor: Editor | null) {
    editorsRef.current[key] = editor;
  }

  const maxPoints = 1 + hints.length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Link
            href="/admin/curriculum"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Kembali ke Kurikulum
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Editor Materi
            </h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${
                isPublished
                  ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                  : "bg-amber-50 text-amber-700 ring-amber-200"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${isPublished ? "bg-emerald-500" : "bg-amber-500"}`}
                aria-hidden="true"
              />
              {isPublished ? "Published" : "Draft"}
            </span>
          </div>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500">
            Susun penjelasan materi, soal latihan, pembahasan, kunci jawaban OSN, dan petunjuk
            berurutan. Rumus dan gambar dirender menjadi HTML statis agar ringan bagi siswa.
          </p>
        </div>

        <div className="flex flex-col items-start gap-2 sm:items-end">
          <SaveIndicator
            state={saveState}
            isPublished={isPublished}
            lastSavedAt={lastSavedAt}
            errorText={saveError}
          />
          <Button
            onClick={() => {
              void handlePrimaryAction();
            }}
            loading={publishing}
            disabled={publishing}
            className="w-full sm:w-auto"
          >
            {isPublished ? (
              <>
                <Save className="h-4 w-4" aria-hidden="true" />
                Simpan Perubahan
              </>
            ) : (
              <>
                <Send className="h-4 w-4" aria-hidden="true" />
                Simpan &amp; Publish
              </>
            )}
          </Button>
          <p className="max-w-[16rem] text-[11px] leading-4 text-slate-500 sm:text-right">
            {isPublished
              ? "Materi sudah Published. Perubahan disimpan secara manual."
              : "Auto-save draft berjalan 3 detik setelah berhenti mengetik. Tombol utama menyimpan lalu menerbitkan ke siswa."}
          </p>
        </div>
      </div>

      <AdminNotice notice={notice} onDismiss={() => setNotice(null)} />
      {pageError ? <Alert tone="error">{pageError}</Alert> : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-5">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm shadow-slate-900/[0.03] sm:p-5">
            <label htmlFor="lesson-title" className="mb-1.5 block text-sm font-bold text-slate-900">
              Judul Materi <span className="text-rose-500">*</span>
            </label>
            <input
              id="lesson-title"
              type="text"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                markChanged();
              }}
              disabled={publishing}
              maxLength={MAX_TITLE_LENGTH}
              placeholder="Contoh: Pengenalan Algoritma dan Kompleksitas"
              className={inputClass}
            />
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>Judul tampil pada daftar materi siswa.</span>
              <span className="font-mono">
                {Array.from(title).length}/{MAX_TITLE_LENGTH}
              </span>
            </div>
          </section>

          <ContentSection
            step={1}
            title="Penjelasan Materi"
            description="Tuliskan konsep, teori, dan contoh materi. Mendukung teks, blok kode, gambar, serta rumus matematika."
          >
            <TiptapField
              initialContent={lesson.content_json}
              placeholder="Tulis penjelasan materi di sini..."
              ariaLabel="Area editor penjelasan materi"
              onChange={markChanged}
              onOpenFormula={() => setFormulaTarget("content")}
              onReady={(editor) => handleEditorReady("content", editor)}
            />
          </ContentSection>

          <ContentSection
            step={2}
            title="Soal Latihan"
            description="Tulis pertanyaan latihan OSN. Soal wajib terisi sebelum materi dapat dipublikasikan."
            required
          >
            <TiptapField
              initialContent={lesson.problem_json}
              placeholder="Tulis soal latihan di sini..."
              ariaLabel="Area editor soal latihan"
              onChange={markChanged}
              onOpenFormula={() => setFormulaTarget("problem")}
              onReady={(editor) => handleEditorReady("problem", editor)}
            />
          </ContentSection>

          <ContentSection
            step={3}
            title="Pembahasan Cara Pengerjaan"
            description="Tulis langkah pengerjaan atau pembahasan yang akan tampil setelah siswa menjawab dengan benar."
          >
            <TiptapField
              initialContent={lesson.explanation_json}
              placeholder="Tulis pembahasan cara pengerjaan di sini..."
              ariaLabel="Area editor pembahasan cara pengerjaan"
              onChange={markChanged}
              onOpenFormula={() => setFormulaTarget("explanation")}
              onReady={(editor) => handleEditorReady("explanation", editor)}
            />
          </ContentSection>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-28 xl:self-start">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm shadow-slate-900/[0.03] sm:p-5">
            <div>
              <h2 className="text-sm font-bold tracking-tight text-slate-900">Kunci Jawaban OSN</h2>
              <p className="mt-0.5 text-xs leading-5 text-slate-500">
                Isian singkat dengan format OSN.
              </p>
            </div>
            <div className="mt-3">
              <label
                htmlFor="lesson-answer-key"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Kunci Jawaban <span className="text-rose-500">*</span>
              </label>
              <input
                id="lesson-answer-key"
                type="text"
                value={answerKey}
                onChange={handleAnswerKeyChange}
                disabled={publishing}
                maxLength={MAX_ANSWER_KEY_LENGTH}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="Contoh: 128 atau YA"
                className={`${inputClass} font-mono uppercase tracking-wider`}
              />
              <p className="mt-1.5 text-xs leading-5 text-slate-500">
                Jawaban hanya berupa angka atau huruf kapital tanpa spasi (contoh: 128 atau YA).
                Spasi dan huruf kecil otomatis diubah saat mengetik.
              </p>
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                <span>Nilai tersimpan</span>
                <span className="font-mono text-xs font-semibold text-slate-800">
                  {answerKey || "—"}
                </span>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm shadow-slate-900/[0.03] sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold tracking-tight text-slate-900">
                  Petunjuk Berurutan
                </h2>
                <p className="mt-0.5 text-xs leading-5 text-slate-500">
                  Petunjuk dibuka siswa satu per satu.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                {hints.length} petunjuk
              </span>
            </div>

            <div
              role="status"
              aria-live="polite"
              className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-xs font-semibold text-indigo-800"
            >
              Total Poin Maksimal: 1 + {hints.length} = {maxPoints} Poin
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={addHint}
              disabled={publishing || hints.length >= MAX_HINTS}
              className="mt-3 w-full"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Tambah Petunjuk
            </Button>
            <p className="mt-1.5 text-[11px] leading-4 text-slate-500">
              Setiap petunjuk yang dibuka mengurangi 1 poin, dengan poin minimal 1.
            </p>

            {hints.length === 0 ? (
              <div className="mt-3 rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs leading-5 text-slate-500">
                Belum ada petunjuk. Siswa dapat langsung menjawab dan mendapatkan 1 poin penuh.
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                {hints.map((hint, index) => (
                  <div
                    key={index}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-indigo-50 text-[10px] font-bold text-indigo-700">
                          {index + 1}
                        </span>
                        Petunjuk {index + 1}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <MiniIconButton
                          label={`Naikkan petunjuk ${index + 1}`}
                          disabled={publishing || index === 0}
                          onClick={() => moveHint(index, -1)}
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </MiniIconButton>
                        <MiniIconButton
                          label={`Turunkan petunjuk ${index + 1}`}
                          disabled={publishing || index === hints.length - 1}
                          onClick={() => moveHint(index, 1)}
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </MiniIconButton>
                        <MiniIconButton
                          label={`Hapus petunjuk ${index + 1}`}
                          tone="danger"
                          disabled={publishing}
                          onClick={() => removeHint(index)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </MiniIconButton>
                      </div>
                    </div>
                    <textarea
                      aria-label={`Petunjuk ${index + 1}`}
                      value={hint}
                      onChange={(event) => updateHint(index, event.target.value)}
                      disabled={publishing}
                      rows={2}
                      maxLength={MAX_HINT_LENGTH}
                      placeholder="Tulis kalimat petunjuk..."
                      className={`${hintTextareaClass} mt-2`}
                    />
                  </div>
                ))}
              </div>
            )}

            {hints.length >= MAX_HINTS ? (
              <p className="mt-2 text-[11px] font-medium text-amber-700">
                Maksimal {MAX_HINTS} petunjuk per materi telah tercapai.
              </p>
            ) : null}
          </section>
        </aside>
      </div>

      {formulaTarget ? (
        <MathFormulaPopup
          onClose={() => setFormulaTarget(null)}
          onInsert={handleInsertFormula}
        />
      ) : null}
    </div>
  );
}

function ContentSection({
  step,
  title,
  description,
  required = false,
  children,
}: {
  step: number;
  title: string;
  description: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm shadow-slate-900/[0.03] sm:p-5">
      <div className="mb-3 flex items-start gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-xs font-bold text-indigo-700 ring-1 ring-indigo-100">
          {step}
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-bold tracking-tight text-slate-900">
            {title}
            {required ? <span className="ml-0.5 text-rose-500">*</span> : null}
          </h2>
          <p className="mt-0.5 text-xs leading-5 text-slate-500">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function MiniIconButton({
  label,
  onClick,
  disabled = false,
  tone = "default",
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: "default" | "danger";
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`flex h-7 w-7 items-center justify-center rounded-lg transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-35 ${
        tone === "danger"
          ? "text-slate-400 hover:bg-rose-50 hover:text-rose-600"
          : "text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
      }`}
    >
      {children}
    </button>
  );
}

function SaveIndicator({
  state,
  isPublished,
  lastSavedAt,
  errorText,
}: {
  state: SaveState;
  isPublished: boolean;
  lastSavedAt: Date | null;
  errorText: string | null;
}) {
  let icon: ReactNode;
  let text: string;
  let tone = "text-slate-500";

  if (state === "saving") {
    icon = <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />;
    tone = "text-indigo-600";
    text = isPublished ? "Menyimpan perubahan..." : "Menyimpan draft...";
  } else if (state === "pending") {
    icon = <CloudUpload className="h-4 w-4" aria-hidden="true" />;
    tone = "text-amber-600";
    text = isPublished
      ? "Perubahan belum disimpan"
      : "Perubahan belum disimpan · auto-save 3 detik";
  } else if (state === "saved") {
    icon = <Check className="h-4 w-4" aria-hidden="true" />;
    tone = "text-emerald-600";
    text = isPublished
      ? `Tersimpan pukul ${formatClock(lastSavedAt)}`
      : `Draft tersimpan pukul ${formatClock(lastSavedAt)}`;
  } else if (state === "error") {
    icon = <CircleAlert className="h-4 w-4" aria-hidden="true" />;
    tone = "text-rose-600";
    text = `Gagal menyimpan draft${errorText ? `: ${errorText}` : ""}`;
  } else if (isPublished) {
    icon = <Check className="h-4 w-4" aria-hidden="true" />;
    text = "Materi Published · simpan manual";
  } else if (lastSavedAt) {
    icon = <Check className="h-4 w-4" aria-hidden="true" />;
    text = `Draft tersimpan pukul ${formatClock(lastSavedAt)}`;
  } else {
    icon = <CloudUpload className="h-4 w-4" aria-hidden="true" />;
    text = "Auto-save draft aktif";
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center gap-1.5 text-xs font-medium ${tone}`}
    >
      {icon}
      <span>{text}</span>
    </div>
  );
}
