"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
  type TransitionEvent as ReactTransitionEvent,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import type { Editor } from "@tiptap/core";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronsDown,
  ChevronsUp,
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
import { hasRichContent, normalizeRichTextHtml } from "@/lib/rich-text";
import type { Lesson, LessonAutosaveInput, LessonUpdateInput } from "@/lib/types";

const MathFormulaPopup = dynamic(() => import("@/components/admin/math-formula-popup"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[color:var(--admin-backdrop)]">
      <div className="admin-surface-soft admin-text-soft flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-medium">
        <Loader2
          className="h-4 w-4 animate-spin text-[color:var(--admin-accent)]"
          aria-hidden="true"
        />
        Memuat editor rumus...
      </div>
    </div>
  ),
});

const AUTOSAVE_DEBOUNCE_MS = 3000;
const MAX_HINTS = 50;
const MAX_ANSWER_KEY_LENGTH = 100;
const MAX_TITLE_LENGTH = 200;
const CLOSED_CONTENT_PANELS: ContentPanelState = {
  content: { open: false, revealed: false },
  problem: { open: false, revealed: false },
  explanation: { open: false, revealed: false },
  hints: { open: false, revealed: false },
};

type EditorKey = "content" | "problem" | "explanation";
type ContentPanelKey = EditorKey | "hints";
type ContentPanel = { open: boolean; revealed: boolean };
type ContentPanelState = Record<ContentPanelKey, ContentPanel>;
type SaveState = "idle" | "pending" | "saving" | "saved" | "error";
type ManualAction = "draft" | "primary" | "to-draft";
type HintDraft = { id: string; html: string };
type FormulaTarget =
  | { kind: "main"; key: EditorKey }
  | { kind: "hint"; id: string };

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
  const [hints, setHints] = useState<HintDraft[]>(() => {
    const sorted = [...(lesson.hints ?? [])].sort((a, b) => a.hint_order - b.hint_order);
    return sorted.map((hint, index) => ({
      id: hint.id || `initial-hint-${index + 1}`,
      html: normalizeRichTextHtml(hint.hint_text),
    }));
  });
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(() =>
    parseDate(lesson.updated_at),
  );
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<ManualAction | null>(null);
  const [confirmingDraft, setConfirmingDraft] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [notice, setNotice] = useState<AdminNoticeData | null>(null);
  const [formulaTarget, setFormulaTarget] = useState<FormulaTarget | null>(null);
  const [openPanels, setOpenPanels] = useState<ContentPanelState>(CLOSED_CONTENT_PANELS);
  const [isSummaryDraft, setIsSummaryDraft] = useState(
    () =>
      !hasRichContent(lesson.problem_html ?? "") &&
      formatAnswerKey(lesson.answer_key ?? "") === "",
  );

  const editorsRef = useRef<Record<EditorKey, Editor | null>>({
    content: null,
    problem: null,
    explanation: null,
  });
  const hintEditorsRef = useRef<Map<string, Editor | null>>(new Map());
  const localHintSeqRef = useRef(0);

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
  const manualLockRef = useRef(false);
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
    if (isPublishedRef.current || manualLockRef.current) {
      return;
    }
    clearAutosaveTimer();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void runAutosave();
    }, AUTOSAVE_DEBOUNCE_MS);
  }

  function updateSummaryDraft(nextAnswerKey = answerKeyRef.current) {
    const problemEditor = editorsRef.current.problem;
    const problemHtml = problemEditor
      ? tiptapJsonToHtml(problemEditor.getJSON())
      : (lesson.problem_html ?? "");
    setIsSummaryDraft(!hasRichContent(problemHtml) && nextAnswerKey === "");
  }

  function markChanged() {
    versionRef.current += 1;
    updateSummaryDraft();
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

  function collectHintHtml(): string[] {
    const result: string[] = [];
    for (const hint of hintsRef.current) {
      const editor = hintEditorsRef.current.get(hint.id);
      const html = editor ? tiptapJsonToHtml(editor.getJSON()) : hint.html;
      const trimmed = html.trim();
      if (hasRichContent(trimmed)) {
        result.push(trimmed);
      }
    }
    return result;
  }

  function buildAutosavePayload(): LessonAutosaveInput {
    return {
      title: titleRef.current.trim(),
      ...buildContentPayload(),
      answer_key: formatAnswerKey(answerKeyRef.current),
      hints: collectHintHtml(),
    };
  }

  async function runAutosave() {
    if (isPublishedRef.current || savingRef.current || manualLockRef.current) {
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

  function validateDraft() {
    const trimmedTitle = titleRef.current.trim();
    if (!trimmedTitle) {
      setPageError("Judul materi wajib diisi.");
      return null;
    }
    if (Array.from(trimmedTitle).length > MAX_TITLE_LENGTH) {
      setPageError("Judul materi maksimal 200 karakter.");
      return null;
    }

    const normalizedAnswerKey = formatAnswerKey(answerKeyRef.current);
    if (Array.from(normalizedAnswerKey).length > MAX_ANSWER_KEY_LENGTH) {
      setPageError("Kunci jawaban maksimal 100 karakter.");
      return null;
    }

    const trimmedHints = collectHintHtml();
    if (trimmedHints.length > MAX_HINTS) {
      setPageError(`Maksimal ${MAX_HINTS} petunjuk per materi.`);
      return null;
    }

    return { title: trimmedTitle, answerKey: normalizedAnswerKey, hints: trimmedHints };
  }

  function validateBeforeSave() {
    const draft = validateDraft();
    if (!draft) {
      return null;
    }

    const contentEditor = editorsRef.current.content;
    const contentHtml = contentEditor
      ? tiptapJsonToHtml(contentEditor.getJSON())
      : (lesson.content_html ?? "");
    if (!hasRichContent(contentHtml)) {
      setPageError("Penjelasan materi wajib diisi sebelum materi dipublikasikan.");
      return null;
    }

    const problemEditor = editorsRef.current.problem;
    const problemHtml = problemEditor
      ? tiptapJsonToHtml(problemEditor.getJSON())
      : (lesson.problem_html ?? "");
    const problemFilled = hasRichContent(problemHtml);
    const keyFilled = draft.answerKey !== "";
    if (problemFilled && !keyFilled) {
      setPageError("Kunci jawaban wajib diisi jika soal latihan diisi.");
      return null;
    }
    if (!problemFilled && keyFilled) {
      setPageError("Soal latihan wajib diisi jika kunci jawaban diisi.");
      return null;
    }

    return draft;
  }

  async function runManualSave(action: "draft" | "primary") {
    if (manualLockRef.current) {
      return;
    }
    setNotice(null);
    setPageError(null);

    const firstCheck = action === "draft" ? validateDraft() : validateBeforeSave();
    if (!firstCheck) {
      return;
    }

    const wasPublished = isPublishedRef.current;
    const actionKey: ManualAction =
      action === "draft" ? (wasPublished ? "to-draft" : "draft") : "primary";

    manualLockRef.current = true;
    clearAutosaveTimer();
    setConfirmingDraft(false);
    setActiveAction(actionKey);
    setSaveState("saving");
    setSaveError(null);

    let savedVersion = -1;
    let saveSucceeded = false;

    const request = (async () => {
      try {
        if (inFlightRef.current) {
          try {
            await inFlightRef.current;
          } catch {
            // Auto-save already reports its own error; the manual save can proceed.
          }
        }
        const validated = action === "draft" ? validateDraft() : validateBeforeSave();
        if (!validated) {
          return;
        }

        savedVersion = versionRef.current;
        const payload: LessonUpdateInput = {
          title: validated.title,
          status: action === "draft" ? "draft" : "published",
          ...buildContentPayload(),
          answer_key: validated.answerKey,
          hints: validated.hints,
        };

        await api.admin.updateLesson(lesson.id, payload);
        if (!mountedRef.current) {
          return;
        }

        saveSucceeded = true;
        const savedAt = new Date();
        if (action === "draft") {
          isPublishedRef.current = false;
          setIsPublished(false);
          setNotice({
            tone: "success",
            text: wasPublished
              ? `Materi disimpan sebagai draft dan disembunyikan sementara dari siswa. Draft tersimpan pukul ${formatClock(savedAt)}.`
              : `Draft tersimpan pukul ${formatClock(savedAt)}.`,
          });
        } else {
          isPublishedRef.current = true;
          setIsPublished(true);
          setNotice({
            tone: "success",
            text: wasPublished
              ? `Perubahan materi berhasil disimpan pukul ${formatClock(savedAt)}.`
              : "Materi berhasil dipublikasikan dan kini dapat diakses siswa.",
          });
        }

        setLastSavedAt(savedAt);
        setSaveError(null);
        clearAutosaveTimer();
        if (versionRef.current === savedVersion) {
          setSaveState("saved");
        } else {
          setSaveState("pending");
        }
        await queryClient.invalidateQueries({ queryKey: ["admin"] });
      } catch (error) {
        if (!mountedRef.current) {
          return;
        }
        const message = getErrorMessage(error);
        setPageError(message);
        setSaveState("error");
        setSaveError(message);
      } finally {
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = request;
    try {
      await request;
    } finally {
      manualLockRef.current = false;
      if (mountedRef.current) {
        setActiveAction(null);
        if (saveSucceeded && versionRef.current !== savedVersion && !isPublishedRef.current) {
          setSaveState("pending");
          scheduleAutosave();
        }
      }
    }
  }

  function handleSaveDraft() {
    void runManualSave("draft");
  }

  function handlePrimaryAction() {
    void runManualSave("primary");
  }

  function handleAnswerKeyChange(event: ChangeEvent<HTMLInputElement>) {
    const formatted = formatAnswerKey(event.target.value);
    event.target.value = formatted;
    setAnswerKey(formatted);
    if (formatted !== answerKeyRef.current) {
      answerKeyRef.current = formatted;
      markChanged();
    }
  }

  function addHint() {
    if (hints.length >= MAX_HINTS) {
      return;
    }
    localHintSeqRef.current += 1;
    const id = `local-hint-${localHintSeqRef.current}`;
    setHints((previous) => [...previous, { id, html: "" }]);
    markChanged();
  }

  function updateHintHtml(id: string, html: string) {
    setHints((previous) =>
      previous.map((hint) => (hint.id === id ? { ...hint, html } : hint)),
    );
  }

  function removeHint(id: string) {
    setHints((previous) => previous.filter((hint) => hint.id !== id));
    hintEditorsRef.current.delete(id);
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
    const targetEditor =
      formulaTarget.kind === "main"
        ? editorsRef.current[formulaTarget.key]
        : hintEditorsRef.current.get(formulaTarget.id) ?? null;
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
    if (key === "problem" && editor) {
      updateSummaryDraft();
    }
  }

  function handleHintEditorReady(id: string, editor: Editor | null) {
    if (editor) {
      hintEditorsRef.current.set(id, editor);
    } else {
      hintEditorsRef.current.delete(id);
    }
  }

  function toggleContentPanel(key: ContentPanelKey) {
    setOpenPanels((current) => {
      const isOpen = current[key].open;
      return {
        ...current,
        [key]: isOpen
          ? { open: false, revealed: false }
          : { open: true, revealed: false },
      };
    });
  }

  function openAllContentPanels() {
    setOpenPanels((current) => ({
      content: current.content.open ? current.content : { open: true, revealed: false },
      problem: current.problem.open ? current.problem : { open: true, revealed: false },
      explanation: current.explanation.open
        ? current.explanation
        : { open: true, revealed: false },
      hints: current.hints.open ? current.hints : { open: true, revealed: false },
    }));
  }

  function closeAllContentPanels() {
    setOpenPanels(CLOSED_CONTENT_PANELS);
  }

  const markContentPanelRevealed = useCallback((key: ContentPanelKey) => {
    setOpenPanels((current) => {
      const panel = current[key];
      if (!panel.open || panel.revealed) {
        return current;
      }
      return { ...current, [key]: { ...panel, revealed: true } };
    });
  }, []);

  const filledHintCount = hints.filter((hint) => hasRichContent(hint.html)).length;
  const maxPoints = 1 + filledHintCount;
  const busy = activeAction !== null;
  const savingLabel =
    activeAction === "draft" || activeAction === "to-draft"
      ? "Menyimpan draft..."
      : activeAction === "primary"
        ? isPublished
          ? "Menyimpan perubahan..."
          : "Menyimpan & menerbitkan..."
        : undefined;

  return (
    <div className="admin-editor-page space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Link
            href="/admin/curriculum"
            className="admin-text-accent admin-hover-accent inline-flex items-center gap-1.5 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Kembali ke Kurikulum
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="admin-heading text-2xl font-bold tracking-tight sm:text-3xl">
              Editor Materi
            </h1>
            <span
              className={`admin-badge inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                isPublished ? "admin-badge-emerald" : "admin-badge-amber"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isPublished ? "admin-dot-emerald" : "admin-dot-amber"
                }`}
                aria-hidden="true"
              />
              {isPublished ? "Published" : "Draft"}
            </span>
          </div>
          <p className="admin-text-muted mt-1 max-w-3xl text-sm leading-6">
            Susun penjelasan materi, soal latihan, pembahasan, kunci jawaban OSN, dan petunjuk
            berurutan. Rumus dan gambar dirender menjadi HTML statis agar ringan bagi siswa.
          </p>
        </div>

        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <SaveIndicator
            state={saveState}
            isPublished={isPublished}
            lastSavedAt={lastSavedAt}
            errorText={saveError}
            savingLabel={savingLabel}
          />
          <p className="admin-text-muted max-w-[16rem] text-[11px] leading-4 sm:text-right">
            {isPublished
              ? "Materi sudah Published. Perubahan disimpan secara manual."
              : "Auto-save draft berjalan 3 detik setelah berhenti mengetik."}
          </p>
        </div>
      </div>

      <AdminNotice notice={notice} onDismiss={() => setNotice(null)} />
      {pageError ? <Alert tone="error">{pageError}</Alert> : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-5">
          <section className="admin-card admin-editor-section rounded-2xl p-4 sm:p-5">
            <label htmlFor="lesson-title" className="admin-heading mb-1.5 block text-sm font-bold">
              Judul Materi <span className="text-[color:var(--admin-danger)]">*</span>
            </label>
            <input
              id="lesson-title"
              type="text"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                markChanged();
              }}
              disabled={busy}
              maxLength={MAX_TITLE_LENGTH}
              placeholder="Contoh: Pengenalan Algoritma dan Kompleksitas"
              className={inputClass}
            />
            <div className="admin-text-muted mt-1.5 flex items-center justify-between gap-2 text-[11px]">
              <span>Judul tampil pada daftar materi siswa.</span>
              <span className="font-mono">
                {Array.from(title).length}/{MAX_TITLE_LENGTH}
              </span>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={openAllContentPanels}>
              <ChevronsUp className="h-3.5 w-3.5" aria-hidden="true" />
              Buka Semua
            </Button>
            <Button variant="secondary" size="sm" onClick={closeAllContentPanels}>
              <ChevronsDown className="h-3.5 w-3.5" aria-hidden="true" />
              Tutup Semua
            </Button>
          </div>

          <ContentSection
            panelKey="content"
            open={openPanels.content.open}
            revealed={openPanels.content.revealed}
            onToggle={() => toggleContentPanel("content")}
            onRevealed={markContentPanelRevealed}
            step={1}
            title="Penjelasan Materi"
            description="Tuliskan konsep, teori, dan contoh materi. Mendukung teks, blok kode, gambar, serta rumus matematika."
            required
          >
            <TiptapField
              initialContent={lesson.content_json}
              placeholder="Tulis penjelasan materi di sini..."
              ariaLabel="Area editor penjelasan materi"
              onChange={markChanged}
              onOpenFormula={() => setFormulaTarget({ kind: "main", key: "content" })}
              onReady={(editor) => handleEditorReady("content", editor)}
            />
          </ContentSection>

          <ContentSection
            panelKey="problem"
            open={openPanels.problem.open}
            revealed={openPanels.problem.revealed}
            onToggle={() => toggleContentPanel("problem")}
            onRevealed={markContentPanelRevealed}
            step={2}
            title="Soal Latihan"
            description="Opsional. Isi berpasangan dengan Kunci Jawaban; biarkan kosong untuk Materi Rangkuman."
          >
            <TiptapField
              initialContent={lesson.problem_json}
              placeholder="Tulis soal latihan di sini..."
              ariaLabel="Area editor soal latihan"
              onChange={markChanged}
              onOpenFormula={() => setFormulaTarget({ kind: "main", key: "problem" })}
              onReady={(editor) => handleEditorReady("problem", editor)}
            />
          </ContentSection>

          <ContentSection
            panelKey="explanation"
            open={openPanels.explanation.open}
            revealed={openPanels.explanation.revealed}
            onToggle={() => toggleContentPanel("explanation")}
            onRevealed={markContentPanelRevealed}
            step={3}
            title="Pembahasan Cara Pengerjaan"
            description="Tulis langkah pengerjaan atau pembahasan yang akan tampil setelah siswa menjawab dengan benar."
          >
            <TiptapField
              initialContent={lesson.explanation_json}
              placeholder="Tulis pembahasan cara pengerjaan di sini..."
              ariaLabel="Area editor pembahasan cara pengerjaan"
              onChange={markChanged}
              onOpenFormula={() => setFormulaTarget({ kind: "main", key: "explanation" })}
              onReady={(editor) => handleEditorReady("explanation", editor)}
            />
          </ContentSection>

          <ContentSection
            panelKey="hints"
            open={openPanels.hints.open}
            revealed={openPanels.hints.revealed}
            onToggle={() => toggleContentPanel("hints")}
            onRevealed={markContentPanelRevealed}
            step={4}
            title="Petunjuk Pengerjaan"
            description="Tambahkan petunjuk berurutan yang dapat dibuka siswa satu per satu. Setiap petunjuk mengurangi 1 poin."
          >
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-[color:var(--admin-accent-border)] bg-[color:var(--admin-accent-bg)] px-3 py-2 text-xs font-semibold text-[color:var(--admin-accent-text-strong)]"
            >
              Total Poin Maksimal: 1 + {filledHintCount} = {maxPoints} Poin
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="admin-badge admin-badge-neutral rounded-full px-2 py-0.5 text-[10px] font-semibold">
                  {hints.length} petunjuk
                </span>
                {hints.length > filledHintCount ? (
                  <span className="admin-text-muted text-[11px]">
                    {hints.length - filledHintCount} masih kosong dan akan diabaikan
                  </span>
                ) : null}
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={addHint}
                disabled={busy || hints.length >= MAX_HINTS}
                className="shrink-0"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Tambah Petunjuk
              </Button>
            </div>
            <p className="admin-text-muted mt-1.5 text-[11px] leading-4">
              Setiap petunjuk yang dibuka mengurangi 1 poin, dengan poin minimal 1. Petunjuk kosong
              tidak disimpan dan tidak dihitung.
            </p>

            {hints.length === 0 ? (
              <div className="admin-text-muted mt-3 rounded-xl border border-dashed border-[color:var(--admin-border)] px-3 py-4 text-center text-xs leading-5">
                Belum ada petunjuk. Siswa dapat langsung menjawab dan mendapatkan 1 poin penuh.
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                {hints.map((hint, index) => (
                  <div key={hint.id} className="admin-surface-soft rounded-xl p-2.5">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="admin-text-soft inline-flex items-center gap-1.5 text-xs font-semibold">
                        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[color:var(--admin-accent-bg)] text-[10px] font-bold text-[color:var(--admin-accent-text)]">
                          {index + 1}
                        </span>
                        Petunjuk {index + 1}
                        {!hasRichContent(hint.html) ? (
                          <span className="admin-badge admin-badge-neutral rounded-full px-1.5 py-0.5 text-[10px] font-medium">
                            Kosong
                          </span>
                        ) : null}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <MiniIconButton
                          label={`Naikkan petunjuk ${index + 1}`}
                          disabled={busy || index === 0}
                          onClick={() => moveHint(index, -1)}
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </MiniIconButton>
                        <MiniIconButton
                          label={`Turunkan petunjuk ${index + 1}`}
                          disabled={busy || index === hints.length - 1}
                          onClick={() => moveHint(index, 1)}
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </MiniIconButton>
                        <MiniIconButton
                          label={`Hapus petunjuk ${index + 1}`}
                          tone="danger"
                          disabled={busy}
                          onClick={() => removeHint(hint.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </MiniIconButton>
                      </div>
                    </div>
                    <TiptapField
                      initialContent={hint.html}
                      placeholder="Tulis kalimat petunjuk..."
                      ariaLabel={`Area editor petunjuk ${index + 1}`}
                      onChange={markChanged}
                      onHtmlChange={(html) => updateHintHtml(hint.id, html)}
                      onOpenFormula={() => setFormulaTarget({ kind: "hint", id: hint.id })}
                      onReady={(editor) => handleHintEditorReady(hint.id, editor)}
                      compact
                    />
                  </div>
                ))}
              </div>
            )}

            {hints.length >= MAX_HINTS ? (
              <p className="admin-text-amber mt-2 text-[11px] font-medium">
                Maksimal {MAX_HINTS} petunjuk per materi telah tercapai.
              </p>
            ) : null}
          </ContentSection>
        </div>

        <aside className="admin-editor-sidebar space-y-4 xl:sticky xl:top-4 xl:max-h-[calc(100dvh-2rem)] xl:self-start xl:overflow-y-auto xl:overscroll-contain xl:pr-1">
          <section className="admin-card admin-editor-panel rounded-2xl p-4 sm:p-5">
            <div>
              <h2 className="admin-heading text-sm font-bold tracking-tight">Kunci Jawaban OSN</h2>
              <p className="admin-text-muted mt-0.5 text-xs leading-5">
                Opsional dan berpasangan dengan Soal Latihan. Isian singkat dengan format OSN.
              </p>
            </div>
            {isSummaryDraft ? (
              <div
                role="status"
                className="admin-text-muted mt-3 rounded-lg border border-[color:var(--admin-border-soft)] bg-[color:var(--admin-tint-bg)] px-3 py-2 text-[11px] leading-5"
              >
                Soal dan Kunci Jawaban kosong. Materi ini menjadi Materi Rangkuman: siswa otomatis
                menyelesaikannya saat membuka materi dan mendapat 1 poin.
              </div>
            ) : null}
            <div className="mt-3">
              <label
                htmlFor="lesson-answer-key"
                className="admin-text-secondary mb-1.5 block text-xs font-semibold"
              >
                Kunci Jawaban <span className="admin-text-muted font-normal">(opsional)</span>
              </label>
              <input
                id="lesson-answer-key"
                type="text"
                value={answerKey}
                onChange={handleAnswerKeyChange}
                disabled={busy}
                maxLength={MAX_ANSWER_KEY_LENGTH}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="Contoh: 128 atau YA"
                className={`${inputClass} font-mono uppercase tracking-wider`}
              />
              <p className="admin-text-muted mt-1.5 text-xs leading-5">
                Jawaban hanya berupa angka atau huruf kapital tanpa spasi (contoh: 128 atau YA).
                Spasi dan huruf kecil otomatis diubah saat mengetik.
              </p>
              <div className="admin-text-muted mt-2 flex items-center justify-between gap-2 rounded-lg bg-[color:var(--admin-tint-bg)] px-3 py-2 text-[11px]">
                <span>Nilai tersimpan</span>
                <span className="admin-heading font-mono text-xs font-semibold">
                  {answerKey || "—"}
                </span>
              </div>
            </div>
          </section>

          <section className="admin-card admin-editor-panel rounded-2xl p-4 sm:p-5">
            <div className="flex flex-col gap-3">
              <SaveIndicator
                state={saveState}
                isPublished={isPublished}
                lastSavedAt={lastSavedAt}
                errorText={saveError}
                savingLabel={savingLabel}
              />

              <div className="flex flex-col gap-2">
                {isPublished ? (
                  <>
                    <Button
                      onClick={handlePrimaryAction}
                      loading={activeAction === "primary"}
                      disabled={busy}
                      className="w-full"
                    >
                      <Save className="h-4 w-4" aria-hidden="true" />
                      Simpan Perubahan
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => setConfirmingDraft(true)}
                      loading={activeAction === "to-draft"}
                      disabled={busy}
                      className="w-full"
                    >
                      <Save className="h-4 w-4" aria-hidden="true" />
                      Simpan sebagai Draft
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="secondary"
                      onClick={handleSaveDraft}
                      loading={activeAction === "draft"}
                      disabled={busy}
                      className="w-full"
                    >
                      <Save className="h-4 w-4" aria-hidden="true" />
                      Simpan Draft
                    </Button>
                    <Button
                      onClick={handlePrimaryAction}
                      loading={activeAction === "primary"}
                      disabled={busy}
                      className="w-full"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      Simpan &amp; Publish
                    </Button>
                  </>
                )}
              </div>

              {confirmingDraft && isPublished ? (
                <div
                  role="alertdialog"
                  aria-labelledby="confirm-draft-title"
                  aria-describedby="confirm-draft-description"
                  className="rounded-xl border border-[color:var(--admin-amber-border)] bg-[color:var(--admin-amber-bg)] p-3"
                >
                  <p
                    id="confirm-draft-title"
                    className="text-xs font-semibold text-[color:var(--admin-amber-text-strong)]"
                  >
                    Simpan sebagai draft?
                  </p>
                  <p
                    id="confirm-draft-description"
                    className="admin-text-amber mt-1 text-[11px] leading-4"
                  >
                    Materi akan disembunyikan sementara dari siswa sampai dipublikasikan kembali.
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={handleSaveDraft}
                      loading={activeAction === "to-draft"}
                      disabled={busy}
                    >
                      Ya, Jadikan Draft
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setConfirmingDraft(false)}
                      disabled={busy}
                    >
                      Batal
                    </Button>
                  </div>
                </div>
              ) : null}

              <p className="admin-text-muted text-[11px] leading-4">
                {isPublished
                  ? "Materi Published. Simpan Perubahan tetap menampilkan materi ke siswa; Simpan sebagai Draft menyembunyikannya sementara."
                  : "Auto-save draft berjalan 3 detik setelah berhenti mengetik. Simpan Draft menyimpan langsung tanpa menunggu dan tanpa mewajibkan soal atau kunci jawaban."}
              </p>
            </div>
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
  panelKey,
  open,
  revealed,
  onToggle,
  onRevealed,
  step,
  title,
  description,
  required = false,
  children,
}: {
  panelKey: ContentPanelKey;
  open: boolean;
  revealed: boolean;
  onToggle: () => void;
  onRevealed: (key: ContentPanelKey) => void;
  step: number;
  title: string;
  description: string;
  required?: boolean;
  children: ReactNode;
}) {
  const panelId = `lesson-editor-panel-${panelKey}`;

  useEffect(() => {
    if (!open || revealed) {
      return;
    }

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const timeoutId = window.setTimeout(
      () => onRevealed(panelKey),
      prefersReducedMotion ? 40 : 420,
    );

    return () => window.clearTimeout(timeoutId);
  }, [open, revealed, onRevealed, panelKey]);

  function handlePanelTransitionEnd(event: ReactTransitionEvent<HTMLDivElement>) {
    if (!open || revealed || event.target !== event.currentTarget) {
      return;
    }
    if (event.propertyName === "grid-template-rows") {
      onRevealed(panelKey);
    }
  }

  return (
    <section className="admin-card admin-editor-section rounded-2xl p-4 sm:p-5">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className="flex w-full items-start gap-3 rounded-xl text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[color:var(--admin-accent-bg)] text-xs font-bold text-[color:var(--admin-accent-text)] ring-1 ring-[color:var(--admin-border-soft)]">
          {step}
        </span>
        <span className="min-w-0 flex-1">
          <span className="admin-heading block text-sm font-bold tracking-tight">
            {title}
            {required ? (
              <span className="ml-0.5 text-[color:var(--admin-danger)]">*</span>
            ) : null}
          </span>
          <span className="admin-text-muted mt-0.5 block text-xs leading-5">{description}</span>
        </span>
        <span
          className="admin-border admin-bg-tint admin-text-secondary flex h-8 w-8 shrink-0 items-center justify-center rounded-full border"
          aria-hidden="true"
        >
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-300 ease-out motion-reduce:transition-none ${
              open ? "rotate-0" : "-rotate-90"
            }`}
          />
        </span>
      </button>

      <div
        id={panelId}
        onTransitionEnd={handlePanelTransitionEnd}
        inert={!open ? true : undefined}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div
          className={`min-h-0 ${
            open && revealed ? "overflow-visible" : "overflow-hidden"
          }`}
        >
          <div className="pt-3">{children}</div>
        </div>
      </div>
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
      className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-35 ${
        tone === "danger"
          ? "text-[color:var(--admin-faint)] hover:bg-[color:var(--admin-danger-bg)] hover:text-[color:var(--admin-danger-text)]"
          : "text-[color:var(--admin-faint)] hover:bg-[color:var(--admin-accent-bg)] hover:text-[color:var(--admin-accent-text)]"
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
  savingLabel,
}: {
  state: SaveState;
  isPublished: boolean;
  lastSavedAt: Date | null;
  errorText: string | null;
  savingLabel?: string;
}) {
  let icon: ReactNode;
  let text: string;
  let tone = "text-[color:var(--admin-muted)]";

  if (state === "saving") {
    icon = <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />;
    tone = "text-[color:var(--admin-accent)]";
    text = savingLabel ?? (isPublished ? "Menyimpan perubahan..." : "Menyimpan draft...");
  } else if (state === "pending") {
    icon = <CloudUpload className="h-4 w-4" aria-hidden="true" />;
    tone = "text-[color:var(--admin-amber)]";
    text = isPublished
      ? "Perubahan belum disimpan"
      : "Perubahan belum disimpan · auto-save 3 detik";
  } else if (state === "saved") {
    icon = <Check className="h-4 w-4" aria-hidden="true" />;
    tone = "text-[color:var(--admin-emerald)]";
    text = isPublished
      ? `Tersimpan pukul ${formatClock(lastSavedAt)}`
      : `Draft tersimpan pukul ${formatClock(lastSavedAt)}`;
  } else if (state === "error") {
    icon = <CircleAlert className="h-4 w-4" aria-hidden="true" />;
    tone = "text-[color:var(--admin-danger)]";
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
