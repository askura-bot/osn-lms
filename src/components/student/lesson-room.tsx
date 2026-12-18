"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Lightbulb,
  ListChecks,
  Send,
  Sparkles,
  Target,
  Trophy,
  ZoomIn,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { ImageLightbox } from "@/components/student/image-lightbox";
import { Alert, Button, inputClass, labelClass } from "@/components/ui";
import { ApiError, api, getErrorMessage } from "@/lib/api";
import { normalizeRichTextHtml } from "@/lib/rich-text";
import {
  STUDENT_QUERY_STALE_TIME,
  studentLeaderboardKey,
  studentLessonKey,
  studentTreeKey,
} from "@/lib/student-query";
import type { StudentLesson } from "@/lib/types";

function normalizeAnswer(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}

interface LessonRoomProps {
  lessonId: string;
  lesson: StudentLesson;
}

export function LessonRoom({ lessonId, lesson }: LessonRoomProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, updateUser, refreshUser } = useAuth();

  const [activeTab, setActiveTab] = useState<"material" | "question">("material");
  const [answer, setAnswer] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [wrongAnswer, setWrongAnswer] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(
    lesson.is_solved ? 0 : Math.max(0, lesson.cooldown_seconds),
  );
  const [hintLoading, setHintLoading] = useState(false);
  const [hintError, setHintError] = useState<string | null>(null);
  const [earnedNotice, setEarnedNotice] = useState<number | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; alt: string } | null>(
    null,
  );
  const solutionRef = useRef<HTMLDivElement>(null);
  const closeLightbox = useCallback(() => setLightboxImage(null), []);

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      setCooldown((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (earnedNotice === null) {
      return;
    }
    const timer = window.setTimeout(() => {
      solutionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [earnedNotice, activeTab]);

  const potentialPoints = Math.max(1, 1 + lesson.total_hints - lesson.hints_opened);
  const openedHints = [...(lesson.opened_hints ?? [])].sort(
    (a, b) => a.hint_order - b.hint_order,
  );

  function handleContentClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target;
    if (target instanceof HTMLImageElement) {
      event.preventDefault();
      const src = target.currentSrc || target.src;
      if (src) {
        setLightboxImage({ src, alt: target.alt || "Gambar materi" });
      }
    }
  }

  function handleAnswerChange(value: string) {
    setAnswer(normalizeAnswer(value));
    if (submitError) {
      setSubmitError(null);
    }
  }

  async function handleUnlockHint() {
    if (
      hintLoading ||
      lesson.is_solved ||
      lesson.total_hints === 0 ||
      lesson.hints_opened >= lesson.total_hints
    ) {
      return;
    }
    setHintLoading(true);
    setHintError(null);
    try {
      const result = await api.student.unlockHint(lessonId);
      queryClient.setQueryData<StudentLesson>(studentLessonKey(lessonId), (current) => {
        if (!current) {
          return current;
        }
        const existing = current.opened_hints ?? [];
        const alreadyOpened = existing.some((hint) => hint.hint_order === result.hint_order);
        const openedHintsNext = alreadyOpened
          ? existing
          : [
              ...existing,
              { hint_order: result.hint_order, hint_text: result.hint_text },
            ].sort((a, b) => a.hint_order - b.hint_order);
        return {
          ...current,
          opened_hints: openedHintsNext,
          hints_opened: result.hints_opened,
          total_hints: result.total_hints,
        };
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: studentLessonKey(lessonId) });
      }
      setHintError(getErrorMessage(error));
    } finally {
      setHintLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || lesson.is_solved || cooldown > 0) {
      return;
    }
    const normalized = normalizeAnswer(answer);
    if (!normalized) {
      setSubmitError("Jawaban wajib diisi.");
      return;
    }

    setAnswer(normalized);
    setSubmitting(true);
    setSubmitError(null);

    try {
      const result = await api.student.submitAnswer(lessonId, normalized);
      if (result.is_correct) {
        const earned = result.points_earned ?? 0;
        queryClient.setQueryData<StudentLesson>(studentLessonKey(lessonId), (current) => {
          if (!current) {
            return current;
          }
          return {
            ...current,
            is_solved: true,
            points_earned: result.points_earned ?? current.points_earned,
            cooldown_seconds: 0,
            answer_key: result.answer_key ?? current.answer_key,
            explanation_html: result.explanation_html ?? current.explanation_html,
          };
        });
        setWrongAnswer(false);
        setCooldown(0);
        setEarnedNotice(earned);
        setActiveTab("material");
        if (user) {
          updateUser({ ...user, total_points: user.total_points + earned });
        }
        void refreshUser();
        void queryClient.invalidateQueries({ queryKey: studentLessonKey(lessonId) });
        void queryClient.invalidateQueries({ queryKey: studentTreeKey });
        void queryClient.invalidateQueries({ queryKey: studentLeaderboardKey });
        return;
      }

      setWrongAnswer(true);
      setCooldown(result.cooldown_seconds > 0 ? result.cooldown_seconds : 5);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 409) {
          setSubmitError("Materi ini sudah diselesaikan. Memuat status terbaru...");
          void queryClient.invalidateQueries({ queryKey: studentLessonKey(lessonId) });
        } else if (error.status === 429) {
          const nextCooldown =
            error.cooldownSeconds !== null && error.cooldownSeconds > 0
              ? error.cooldownSeconds
              : 5;
          setWrongAnswer(false);
          setCooldown(nextCooldown);
          setSubmitError(error.message);
        } else {
          setSubmitError(error.message);
        }
      } else {
        setSubmitError(getErrorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  }

  function navigateToNeighbor(targetLessonId: string | null) {
    if (!targetLessonId) {
      return;
    }
    void queryClient.prefetchQuery({
      queryKey: studentLessonKey(targetLessonId),
      queryFn: () => api.student.lesson(targetLessonId),
      staleTime: STUDENT_QUERY_STALE_TIME,
    });
    router.push(`/student/learn/${targetLessonId}`);
  }

  return (
    <div className="flex flex-1 flex-col md:h-full md:min-h-0 md:flex-row md:overflow-hidden">
      <div
        className="student-sticky-bar sticky top-[3.5rem] z-30 border-b px-4 py-2.5 md:hidden"
        role="tablist"
        aria-label="Tampilan materi dan soal"
      >
        <div className="student-glass-soft grid grid-cols-2 gap-1 rounded-2xl p-1">
          <button
            type="button"
            role="tab"
            id="lesson-material-tab"
            aria-selected={activeTab === "material"}
            aria-controls="lesson-material-panel"
            onClick={() => setActiveTab("material")}
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400 ${
              activeTab === "material"
                ? "bg-gradient-to-r from-violet-600 to-purple-500 text-white shadow-lg shadow-violet-900/30 ring-1 ring-white/15"
                : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-100"
            }`}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Materi
          </button>
          <button
            type="button"
            role="tab"
            id="lesson-question-tab"
            aria-selected={activeTab === "question"}
            aria-controls="lesson-question-panel"
            onClick={() => setActiveTab("question")}
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400 ${
              activeTab === "question"
                ? "bg-gradient-to-r from-violet-600 to-purple-500 text-white shadow-lg shadow-violet-900/30 ring-1 ring-white/15"
                : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-100"
            }`}
          >
            <CircleHelp className="h-4 w-4" aria-hidden="true" />
            Soal & Jawab
          </button>
        </div>
      </div>

      <section
        id="lesson-material-panel"
        role="tabpanel"
        aria-labelledby="lesson-material-tab"
        className={`${
          activeTab === "material" ? "block" : "hidden"
        } min-w-0 border-white/[0.06] bg-[rgba(15,18,34,0.52)] md:block md:h-full md:min-h-0 md:w-1/2 md:overflow-y-auto md:border-r`}
      >
        <div className="p-4 sm:p-6 lg:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/student/learn"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 transition hover:text-violet-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Daftar Materi
            </Link>
            {lesson.is_solved ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Selesai
              </span>
            ) : null}
          </div>

          <div className="mt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">
              Materi Pembelajaran
            </p>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-white sm:text-2xl">
              {lesson.title}
            </h1>
            <p className="mt-2 text-xs leading-5 text-slate-400 sm:text-sm">
              Baca materi berikut dengan saksama. Klik gambar untuk membukanya dalam ukuran besar.
            </p>
          </div>

          {lesson.content_html ? (
            <div className="student-glass mt-5 rounded-2xl px-4 py-5 sm:px-6 sm:py-6">
              <div
                className="lesson-content tiptap-content"
                onClick={handleContentClick}
                dangerouslySetInnerHTML={{ __html: lesson.content_html }}
              />
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-white/10 bg-white/[0.03] px-4 py-6 text-sm leading-6 text-slate-400">
              Belum ada teks materi untuk soal ini. Kamu dapat langsung mengerjakan soal di panel
              Soal & Jawab.
            </div>
          )}

          {lesson.is_solved ? (
            <div
              ref={solutionRef}
              className="mt-6 scroll-mt-36 rounded-2xl border border-emerald-400/20 bg-[rgba(16,185,129,0.08)] p-4 shadow-2xl shadow-black/25 backdrop-blur-md sm:p-5 md:scroll-mt-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 shadow-lg shadow-emerald-900/30 ring-1 ring-white/20">
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                      Materi Selesai
                    </p>
                    <h2 className="text-base font-bold tracking-tight text-white">
                      Kunci Jawaban & Pembahasan
                    </h2>
                  </div>
                </div>
                {lesson.points_earned != null ? (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-xs font-bold text-emerald-200">
                    <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                    +{lesson.points_earned} poin
                  </span>
                ) : null}
              </div>

              <div className="student-glass-inset mt-4 rounded-xl px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                  Kunci Jawaban Resmi
                </p>
                <p className="mt-1 break-all font-mono text-base font-bold tracking-wider text-emerald-100 sm:text-lg">
                  {lesson.answer_key || "—"}
                </p>
              </div>

              <div className="mt-4">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-200">
                  Pembahasan Cara Pengerjaan
                </p>
                {lesson.explanation_html ? (
                  <div className="mt-2 rounded-xl border border-emerald-400/15 bg-white/[0.03] px-4 py-4">
                    <div
                      className="lesson-content tiptap-content"
                      onClick={handleContentClick}
                      dangerouslySetInnerHTML={{ __html: lesson.explanation_html }}
                    />
                  </div>
                ) : (
                  <p className="mt-2 rounded-xl border border-emerald-400/15 bg-white/[0.03] px-4 py-3 text-sm leading-6 text-emerald-200/70">
                    Belum ada pembahasan tambahan untuk materi ini.
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section
        id="lesson-question-panel"
        role="tabpanel"
        aria-labelledby="lesson-question-tab"
        className={`${
          activeTab === "question" ? "flex" : "hidden"
        } min-w-0 flex-col border-white/[0.06] bg-[rgba(13,16,30,0.6)] md:flex md:h-full md:min-h-0 md:w-1/2 md:overflow-y-auto`}
      >
        <div className="flex flex-1 flex-col p-4 sm:p-6 lg:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                Soal & Interaksi
              </p>
              <h2 className="mt-1 text-lg font-bold tracking-tight text-white sm:text-xl">
                {lesson.title}
              </h2>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                  lesson.is_solved
                    ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
                    : "border-violet-400/25 bg-violet-500/15 text-violet-200"
                }`}
              >
                <Target className="h-3.5 w-3.5" aria-hidden="true" />
                {lesson.is_solved
                  ? `Selesai · +${lesson.points_earned ?? 0} poin`
                  : `Potensi ${potentialPoints} poin`}
              </span>
              <span className="text-[11px] text-slate-400">
                {lesson.hints_opened} dari {lesson.total_hints} petunjuk dibuka
              </span>
            </div>
          </div>

          <div className="student-glass mt-5 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/20">
                <ListChecks className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-300">
                  Soal
                </p>
                <p className="text-sm font-bold text-slate-100">Kerjakan soal berikut</p>
              </div>
            </div>

            {lesson.problem_html ? (
              <div className="mt-3 rounded-xl border border-white/[0.06] bg-[rgba(32,35,58,0.55)] px-3 py-4 sm:px-4">
                <div
                  className="lesson-content tiptap-content"
                  onClick={handleContentClick}
                  dangerouslySetInnerHTML={{ __html: lesson.problem_html }}
                />
              </div>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-white/10 bg-white/[0.03] px-3 py-4 text-sm leading-6 text-slate-400">
                Teks soal belum tersedia. Silakan hubungi Guru/Tentor.
              </p>
            )}

            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
              Klik gambar pada soal atau materi untuk memperbesar.
            </p>
          </div>

          <div className="student-glass mt-4 rounded-2xl p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/20">
                  <Lightbulb className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    Petunjuk Pengerjaan
                  </p>
                  <p className="text-sm font-bold text-slate-100">
                    {lesson.hints_opened} dari {lesson.total_hints} petunjuk dibuka
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
                Setiap petunjuk -1 poin
              </span>
            </div>

            {openedHints.length > 0 ? (
              <ol className="mt-3 space-y-2">
                {openedHints.map((hint) => (
                  <li
                    key={hint.hint_order}
                    className="flex gap-2.5 rounded-xl border border-amber-400/20 bg-amber-400/[0.07] px-3 py-2.5 text-sm leading-6 text-amber-50"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-[11px] font-bold text-amber-200 ring-1 ring-amber-400/20">
                      {hint.hint_order}
                    </span>
                    <div
                      className="lesson-content tiptap-content min-w-0 flex-1"
                      onClick={handleContentClick}
                      dangerouslySetInnerHTML={{
                        __html: normalizeRichTextHtml(hint.hint_text),
                      }}
                    />
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-white/10 bg-white/[0.03] px-3 py-3 text-xs leading-5 text-slate-400">
                Belum ada petunjuk yang dibuka. Coba kerjakan soal terlebih dahulu, atau buka
                petunjuk satu per satu bila kamu membutuhkannya.
              </p>
            )}

            {hintError ? (
              <Alert tone="error" className="mt-3">
                {hintError}
              </Alert>
            ) : null}

            {!lesson.is_solved &&
            lesson.total_hints > 0 &&
            lesson.hints_opened < lesson.total_hints ? (
              <Button
                variant="secondary"
                size="sm"
                className="mt-3 w-full sm:w-auto"
                loading={hintLoading}
                onClick={() => {
                  void handleUnlockHint();
                }}
              >
                {!hintLoading ? (
                  <Lightbulb className="h-4 w-4" aria-hidden="true" />
                ) : null}
                {hintLoading ? "Membuka petunjuk..." : "Buka Petunjuk berikutnya"}
                {!hintLoading ? (
                  <span className="ml-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-200 ring-1 ring-amber-400/25">
                    -1 poin
                  </span>
                ) : null}
              </Button>
            ) : lesson.total_hints === 0 ? (
              <p className="mt-3 text-xs text-slate-400">
                Materi ini tidak memiliki petunjuk pengerjaan.
              </p>
            ) : (
              <p className="mt-3 text-xs font-medium text-slate-400">
                {lesson.is_solved
                  ? "Soal sudah selesai. Petunjuk tidak lagi memengaruhi poin."
                  : "Semua petunjuk sudah dibuka."}
              </p>
            )}

            <p className="mt-2 text-[11px] leading-5 text-slate-400">
              {lesson.is_solved ? (
                "Poin materi ini tersimpan permanen saat soal berhasil diselesaikan."
              ) : (
                <>
                  Petunjuk dibuka berurutan. Poin akhir = max(1, (1 + total petunjuk) - petunjuk
                  dibuka) ={" "}
                  <span className="font-semibold text-slate-200">{potentialPoints} poin</span>.
                </>
              )}
            </p>
          </div>

          <div className="student-glass mt-4 rounded-2xl p-4 sm:p-5">
            {lesson.is_solved ? (
              <div
                className={`rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.08] p-4 sm:p-5 ${
                  earnedNotice !== null ? "animate-points-pop" : ""
                }`}
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 shadow-lg shadow-emerald-900/30 ring-1 ring-white/20">
                    {earnedNotice !== null ? (
                      <Sparkles className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-emerald-100">
                      {earnedNotice !== null
                        ? "Jawaban Benar! Materi Selesai"
                        : "Materi Sudah Diselesaikan"}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-emerald-100/80">
                      {earnedNotice !== null ? (
                        <>
                          Kamu mendapatkan{" "}
                          <span className="font-bold text-emerald-200">+{earnedNotice} poin</span>.{" "}
                        </>
                      ) : null}
                      {lesson.points_earned != null ? (
                        <>
                          Total poin materi ini:{" "}
                          <span className="font-bold text-emerald-200">
                            +{lesson.points_earned} poin
                          </span>
                          .{" "}
                        </>
                      ) : null}
                      Kunci jawaban dan pembahasan sudah ditampilkan di panel Materi.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate>
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/20">
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                      Jawabanmu
                    </p>
                    <p className="text-sm font-bold text-slate-100">Tulis jawaban akhir</p>
                  </div>
                </div>

                <label htmlFor="lesson-answer" className={`${labelClass} mt-3`}>
                  Jawaban <span className="text-rose-400">*</span>
                </label>
                <input
                  id="lesson-answer"
                  name="answer"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={100}
                  value={answer}
                  disabled={submitting}
                  onChange={(event) => handleAnswerChange(event.target.value)}
                  placeholder="Contoh: 42 atau A"
                  className={`${inputClass} font-mono text-base font-bold uppercase tracking-wider`}
                  aria-describedby="lesson-answer-help"
                />
                <p id="lesson-answer-help" className="mt-1.5 text-[11px] leading-5 text-slate-400">
                  Jawaban otomatis diubah menjadi huruf kapital dan tanpa spasi.
                </p>

                {wrongAnswer ? (
                  <Alert tone="error" className="mt-3">
                    {cooldown > 0
                      ? `Jawaban belum tepat. Coba lagi dalam ${cooldown} detik.`
                      : "Jawaban belum tepat. Periksa kembali jawabanmu lalu coba lagi."}
                  </Alert>
                ) : null}
                {submitError ? (
                  <Alert tone="error" className="mt-3">
                    {submitError}
                  </Alert>
                ) : null}
                {!wrongAnswer && !submitError && cooldown > 0 ? (
                  <Alert tone="warning" className="mt-3">
                    Tunggu {cooldown} detik sebelum mengirim jawaban berikutnya.
                  </Alert>
                ) : null}

                <Button
                  type="submit"
                  className="mt-4 w-full"
                  loading={submitting}
                  disabled={submitting || cooldown > 0 || answer.trim() === ""}
                >
                  {!submitting ? <Send className="h-4 w-4" aria-hidden="true" /> : null}
                  {cooldown > 0 ? `Submit (${cooldown}s)` : "Submit"}
                </Button>
                <p className="mt-2 text-center text-[11px] leading-5 text-slate-400">
                  Jika jawaban salah, tombol Submit dapat digunakan lagi setelah hitung mundur 5
                  detik selesai.
                </p>
              </form>
            )}
          </div>

          <div className="student-sticky-bar sticky bottom-0 z-20 -mx-4 mt-6 flex items-center justify-between gap-2 border-t px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
            <Button
              variant="secondary"
              size="sm"
              className="min-w-0 flex-1 sm:flex-none sm:min-w-28"
              disabled={!lesson.prev_lesson_id}
              aria-label="Materi sebelumnya"
              onClick={() => navigateToNeighbor(lesson.prev_lesson_id)}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Prev
            </Button>
            <span className="hidden shrink-0 text-[11px] text-slate-400 sm:inline">
              Navigasi materi
            </span>
            <Button
              variant="primary"
              size="sm"
              className="min-w-0 flex-1 sm:flex-none sm:min-w-28"
              disabled={!lesson.next_lesson_id}
              aria-label="Materi berikutnya"
              onClick={() => navigateToNeighbor(lesson.next_lesson_id)}
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </section>

      {lightboxImage ? (
        <ImageLightbox
          src={lightboxImage.src}
          alt={lightboxImage.alt}
          onClose={closeLightbox}
        />
      ) : null}
    </div>
  );
}
