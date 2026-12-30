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

function useIsDesktopViewport(): boolean {
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(mediaQuery.matches);
    update();
    mediaQuery.addEventListener("change", update);
    return () => mediaQuery.removeEventListener("change", update);
  }, []);

  return isDesktop;
}

interface LessonRoomProps {
  lessonId: string;
  lesson: StudentLesson;
}

export function LessonRoom({ lessonId, lesson }: LessonRoomProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, updateUser, refreshUser } = useAuth();

  const isDesktop = useIsDesktopViewport();
  const [activeTab, setActiveTab] = useState<"material" | "question">("material");
  const [materialOpen, setMaterialOpen] = useState(true);
  const [questionOpen, setQuestionOpen] = useState(false);
  const [summaryCompleting, setSummaryCompleting] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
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
  const summaryCompletingRef = useRef(false);
  const summaryAutoAttemptedRef = useRef(false);
  const closeLightbox = useCallback(() => setLightboxImage(null), []);

  const completeSummary = useCallback(async () => {
    if (summaryCompletingRef.current) {
      return;
    }
    summaryCompletingRef.current = true;
    setSummaryCompleting(true);
    setSummaryError(null);
    try {
      const result = await api.student.completeSummary(lessonId);
      queryClient.setQueryData<StudentLesson>(studentLessonKey(lessonId), (current) => {
        if (!current) {
          return current;
        }
        return {
          ...current,
          is_solved: true,
          is_summary: true,
          point_value: current.point_value ?? 1,
          points_earned: result.points_earned,
        };
      });
      if (user) {
        updateUser({ ...user, total_points: result.total_points });
      }
      void refreshUser();
      void queryClient.invalidateQueries({ queryKey: studentLessonKey(lessonId) });
      void queryClient.invalidateQueries({ queryKey: studentTreeKey });
      void queryClient.invalidateQueries({ queryKey: studentLeaderboardKey });
    } catch (error) {
      setSummaryError(getErrorMessage(error));
    } finally {
      summaryCompletingRef.current = false;
      setSummaryCompleting(false);
    }
  }, [lessonId, queryClient, refreshUser, updateUser, user]);

  useEffect(() => {
    if (
      !lesson.is_summary ||
      lesson.is_solved ||
      summaryAutoAttemptedRef.current
    ) {
      return;
    }
    summaryAutoAttemptedRef.current = true;
    void completeSummary();
  }, [completeSummary, lesson.is_solved, lesson.is_summary]);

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

  const bothPanelsOpen = materialOpen && questionOpen;
  const materialInert =
    !lesson.is_summary &&
    (isDesktop ? !materialOpen : activeTab !== "material");
  const questionInert =
    !lesson.is_summary &&
    (isDesktop ? !questionOpen : activeTab !== "question");
  const materialVisibility = lesson.is_summary
    ? "block"
    : `${activeTab === "material" ? "block" : "hidden"} ${
        materialOpen ? "md:block" : "md:hidden"
      }`;
  const questionVisibility = `${activeTab === "question" ? "flex" : "hidden"} ${
    questionOpen ? "md:flex" : "md:hidden"
  }`;
  const materialWidth = lesson.is_summary
    ? "md:w-full"
    : bothPanelsOpen
      ? "md:w-1/2"
      : "md:flex-1";
  const questionWidth = bothPanelsOpen ? "md:w-1/2" : "md:flex-1";

  function renderNavigation() {
    return (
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
        <span className="student-text-muted hidden shrink-0 text-[11px] sm:inline">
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
    );
  }

  return (
    <div
      data-lesson-room
      className="flex flex-1 flex-col md:h-dvh md:min-h-0 md:flex-row"
    >
      {!lesson.is_summary ? (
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
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors duration-200 focus-visible:outline focus-visible:outline-2 ${
              activeTab === "material"
                ? "student-nav-active"
                : "student-text-muted student-hover-tint student-hover-heading"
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
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors duration-200 focus-visible:outline focus-visible:outline-2 ${
              activeTab === "question"
                ? "student-nav-active"
                : "student-text-muted student-hover-tint student-hover-heading"
            }`}
          >
            <CircleHelp className="h-4 w-4" aria-hidden="true" />
            Soal & Jawab
          </button>
          </div>
        </div>
      ) : null}

      {!lesson.is_summary && !materialOpen ? (
        <button
          type="button"
          onClick={() => setMaterialOpen(true)}
          aria-label="Tampilkan panel Materi"
          title="Tampilkan panel Materi"
          className="student-border-soft student-bg-panel-left student-text-muted student-hover-tint student-hover-heading hidden shrink-0 flex-col items-center justify-center gap-3 border-r px-0 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] md:sticky md:top-0 md:flex md:h-dvh md:w-12 md:self-start lg:w-14"
        >
          <span className="student-tile-accent flex h-8 w-8 items-center justify-center rounded-lg">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </span>
          <span
            style={{ writingMode: "vertical-rl" }}
            className="rotate-180 text-xs font-semibold tracking-wider"
          >
            Materi
          </span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}

      <section
        id="lesson-material-panel"
        role={lesson.is_summary ? undefined : "tabpanel"}
        aria-labelledby={lesson.is_summary ? undefined : "lesson-material-tab"}
        inert={materialInert ? true : undefined}
        aria-hidden={materialInert ? true : undefined}
        className={`${materialVisibility} ${materialWidth} student-border-soft student-bg-panel-left min-w-0 md:h-full md:min-h-0 md:overflow-y-auto ${
          lesson.is_summary ? "" : "md:border-r"
        }`}
      >
        <div className="p-4 sm:p-6 lg:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/student/learn"
              className="student-link-text inline-flex items-center gap-1.5 text-xs font-semibold transition-colors duration-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Daftar Materi
            </Link>
            <div className="flex items-center gap-2">
              {lesson.is_solved ? (
                <span className="student-badge-emerald inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {lesson.is_summary
                    ? `Selesai · ${lesson.points_earned ?? lesson.point_value ?? 1} poin`
                    : "Selesai"}
                </span>
              ) : lesson.is_summary ? (
                <span className="student-badge-accent inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold">
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  {lesson.point_value ?? 1} poin
                </span>
              ) : null}
              {!lesson.is_summary ? (
                <button
                  type="button"
                  onClick={() => setMaterialOpen(false)}
                  disabled={!questionOpen}
                  aria-label="Sembunyikan panel Materi"
                  title={
                    questionOpen
                      ? "Sembunyikan panel Materi"
                      : "Buka panel Soal & Jawab sebelum menyembunyikan Materi"
                  }
                  className="student-glass-soft student-text-muted student-hover-tint student-hover-heading hidden h-8 w-8 items-center justify-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-40 md:inline-flex"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          <div className="mt-5">
            <p className="student-text-accent text-xs font-semibold uppercase tracking-wider">
              Materi Pembelajaran
            </p>
            <h1 className="student-heading mt-1 text-xl font-bold tracking-tight sm:text-2xl">
              {lesson.title}
            </h1>
            <p className="student-text-muted mt-2 text-xs leading-5 sm:text-sm">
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
            <div className="student-border student-bg-tint student-text-muted mt-5 rounded-2xl border border-dashed px-4 py-6 text-sm leading-6">
              {lesson.is_summary
                ? "Belum ada teks materi untuk materi rangkuman ini."
                : "Belum ada teks materi untuk soal ini. Kamu dapat langsung mengerjakan soal di panel Soal & Jawab."}
            </div>
          )}

          {lesson.is_summary && summaryError ? (
            <div className="student-glass mt-5 rounded-2xl p-4 sm:p-5">
              <Alert tone="error">{summaryError}</Alert>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3"
                loading={summaryCompleting}
                onClick={() => {
                  void completeSummary();
                }}
              >
                Coba Lagi
              </Button>
            </div>
          ) : null}

          {lesson.is_summary && lesson.is_solved ? (
            <div className="student-emerald-notice mt-6 rounded-2xl p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <span className="student-emerald-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="student-text-emerald-strong text-sm font-bold">
                    Materi Rangkuman Selesai
                  </p>
                  <p className="student-text-emerald mt-1 text-sm leading-6">
                    Materi ini selesai otomatis saat dibuka.{" "}
                    {lesson.points_earned != null ? (
                      <>
                        Kamu mendapatkan{" "}
                        <span className="student-text-emerald-strong font-bold">
                          +{lesson.points_earned} poin
                        </span>
                        .
                      </>
                    ) : null}
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {lesson.is_solved && !lesson.is_summary ? (
            <div
              ref={solutionRef}
              className="student-solution-card mt-6 scroll-mt-36 rounded-2xl p-4 sm:p-5 md:scroll-mt-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="student-emerald-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="student-text-emerald text-[11px] font-semibold uppercase tracking-wider">
                      Materi Selesai
                    </p>
                    <h2 className="student-heading text-base font-bold tracking-tight">
                      Kunci Jawaban & Pembahasan
                    </h2>
                  </div>
                </div>
                {lesson.points_earned != null ? (
                  <span className="student-badge-emerald inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold">
                    <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                    +{lesson.points_earned} poin
                  </span>
                ) : null}
              </div>

              <div className="student-glass-inset mt-4 rounded-xl px-4 py-3">
                <p className="student-text-emerald text-[11px] font-semibold uppercase tracking-wider">
                  Kunci Jawaban Resmi
                </p>
                <p className="student-text-emerald-strong mt-1 break-all font-mono text-base font-bold tracking-wider sm:text-lg">
                  {lesson.answer_key || "—"}
                </p>
              </div>

              <div className="mt-4">
                <p className="student-text-emerald-strong text-xs font-bold uppercase tracking-wide">
                  Pembahasan Cara Pengerjaan
                </p>
                {lesson.explanation_html ? (
                  <div className="student-border-emerald-soft student-bg-tint mt-2 rounded-xl border px-4 py-4">
                    <div
                      className="lesson-content tiptap-content"
                      onClick={handleContentClick}
                      dangerouslySetInnerHTML={{ __html: lesson.explanation_html }}
                    />
                  </div>
                ) : (
                  <p className="student-border-emerald-soft student-bg-tint student-text-emerald mt-2 rounded-xl border px-4 py-3 text-sm leading-6">
                    Belum ada pembahasan tambahan untuk materi ini.
                  </p>
                )}
              </div>
            </div>
          ) : null}

          {lesson.is_summary ? renderNavigation() : null}
        </div>
      </section>

      {!lesson.is_summary ? (
        <>
          {!questionOpen ? (
            <button
              type="button"
              onClick={() => setQuestionOpen(true)}
              aria-label="Tampilkan panel Soal & Jawab"
              title="Tampilkan panel Soal & Jawab"
              className="student-border-soft student-bg-panel-right student-text-muted student-hover-tint student-hover-heading hidden shrink-0 flex-col items-center justify-center gap-3 border-l px-0 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] md:sticky md:top-0 md:flex md:h-dvh md:w-12 md:self-start lg:w-14"
            >
              <span className="student-tile-accent flex h-8 w-8 items-center justify-center rounded-lg">
                <CircleHelp className="h-4 w-4" aria-hidden="true" />
              </span>
              <span
                style={{ writingMode: "vertical-rl" }}
                className="text-xs font-semibold tracking-wider"
              >
                Soal &amp; Jawab
              </span>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}

          <section
            id="lesson-question-panel"
            role="tabpanel"
            aria-labelledby="lesson-question-tab"
            inert={questionInert ? true : undefined}
            aria-hidden={questionInert ? true : undefined}
            className={`${questionVisibility} ${questionWidth} student-border-soft student-bg-panel-right min-w-0 flex-col md:h-full md:min-h-0 md:overflow-y-auto`}
          >
        <div className="flex flex-1 flex-col p-4 sm:p-6 lg:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="student-text-accent text-xs font-semibold uppercase tracking-wider">
                Soal & Interaksi
              </p>
              <h2 className="student-heading mt-1 text-lg font-bold tracking-tight sm:text-xl">
                {lesson.title}
              </h2>
            </div>
            <div className="flex shrink-0 items-start gap-2">
              <div className="flex flex-col items-end gap-1">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                    lesson.is_solved ? "student-badge-emerald" : "student-badge-accent"
                  }`}
                >
                  <Target className="h-3.5 w-3.5" aria-hidden="true" />
                  {lesson.is_solved
                    ? `Selesai · +${lesson.points_earned ?? 0} poin`
                    : `Potensi ${potentialPoints} poin`}
                </span>
                <span className="student-text-muted text-[11px]">
                  {lesson.hints_opened} dari {lesson.total_hints} petunjuk dibuka
                </span>
              </div>
              <button
                type="button"
                onClick={() => setQuestionOpen(false)}
                disabled={!materialOpen}
                aria-label="Sembunyikan panel Soal & Jawab"
                title={
                  materialOpen
                    ? "Sembunyikan panel Soal & Jawab"
                    : "Buka panel Materi sebelum menyembunyikan Soal & Jawab"
                }
                className="student-glass-soft student-text-muted student-hover-tint student-hover-heading hidden h-8 w-8 items-center justify-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-40 md:inline-flex"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="student-glass mt-5 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center gap-2.5">
              <span className="student-tile-accent flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
                <ListChecks className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="student-text-accent text-[11px] font-semibold uppercase tracking-wider">
                  Soal
                </p>
                <p className="student-heading text-sm font-bold">Kerjakan soal berikut</p>
              </div>
            </div>

            {lesson.problem_html ? (
              <div className="student-border-soft student-bg-soft mt-3 rounded-xl border px-3 py-4 sm:px-4">
                <div
                  className="lesson-content tiptap-content"
                  onClick={handleContentClick}
                  dangerouslySetInnerHTML={{ __html: lesson.problem_html }}
                />
              </div>
            ) : (
              <p className="student-border student-bg-tint student-text-muted mt-3 rounded-xl border border-dashed px-3 py-4 text-sm leading-6">
                Teks soal belum tersedia. Silakan hubungi Guru/Tentor.
              </p>
            )}

            <p className="student-text-muted mt-3 flex items-center gap-1.5 text-[11px]">
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
              Klik gambar pada soal atau materi untuk memperbesar.
            </p>
          </div>

          <div className="student-glass mt-4 rounded-2xl p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="student-tile-amber flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
                  <Lightbulb className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="student-text-amber text-[11px] font-semibold uppercase tracking-wider">
                    Petunjuk Pengerjaan
                  </p>
                  <p className="student-heading text-sm font-bold">
                    {lesson.hints_opened} dari {lesson.total_hints} petunjuk dibuka
                  </p>
                </div>
              </div>
              <span className="student-badge-amber rounded-full border px-2.5 py-1 text-[11px] font-semibold">
                Setiap petunjuk -1 poin
              </span>
            </div>

            {openedHints.length > 0 ? (
              <ol className="mt-3 space-y-2">
                {openedHints.map((hint) => (
                  <li
                    key={hint.hint_order}
                    className="student-hint-row flex gap-2.5 rounded-xl px-3 py-2.5 text-sm leading-6"
                  >
                    <span className="student-tile-amber flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold">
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
              <p className="student-border student-bg-tint student-text-muted mt-3 rounded-xl border border-dashed px-3 py-3 text-xs leading-5">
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
                  <span className="student-badge-amber ml-1 rounded-full border px-2 py-0.5 text-[10px] font-bold">
                    -1 poin
                  </span>
                ) : null}
              </Button>
            ) : lesson.total_hints === 0 ? (
              <p className="student-text-muted mt-3 text-xs">
                Materi ini tidak memiliki petunjuk pengerjaan.
              </p>
            ) : (
              <p className="student-text-muted mt-3 text-xs font-medium">
                {lesson.is_solved
                  ? "Soal sudah selesai. Petunjuk tidak lagi memengaruhi poin."
                  : "Semua petunjuk sudah dibuka."}
              </p>
            )}

            <p className="student-text-muted mt-2 text-[11px] leading-5">
              {lesson.is_solved ? (
                "Poin materi ini tersimpan permanen saat soal berhasil diselesaikan."
              ) : (
                <>
                  Petunjuk dibuka berurutan. Poin akhir = max(1, (1 + total petunjuk) - petunjuk
                  dibuka) ={" "}
                  <span className="student-heading font-semibold">{potentialPoints} poin</span>.
                </>
              )}
            </p>
          </div>

          <div className="student-glass mt-4 rounded-2xl p-4 sm:p-5">
            {lesson.is_solved ? (
              <div
                className={`student-emerald-notice rounded-2xl p-4 sm:p-5 ${
                  earnedNotice !== null ? "animate-points-pop" : ""
                }`}
              >
                <div className="flex items-start gap-3">
                  <span className="student-emerald-tile flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
                    {earnedNotice !== null ? (
                      <Sparkles className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="student-text-emerald-strong text-sm font-bold">
                      {earnedNotice !== null
                        ? "Jawaban Benar! Materi Selesai"
                        : "Materi Sudah Diselesaikan"}
                    </p>
                    <p className="student-text-emerald mt-1 text-sm leading-6">
                      {earnedNotice !== null ? (
                        <>
                          Kamu mendapatkan{" "}
                          <span className="student-text-emerald-strong font-bold">
                            +{earnedNotice} poin
                          </span>
                          .{" "}
                        </>
                      ) : null}
                      {lesson.points_earned != null ? (
                        <>
                          Total poin materi ini:{" "}
                          <span className="student-text-emerald-strong font-bold">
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
                  <span className="student-tile-emerald flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="student-text-emerald text-[11px] font-semibold uppercase tracking-wider">
                      Jawabanmu
                    </p>
                    <p className="student-heading text-sm font-bold">Tulis jawaban akhir</p>
                  </div>
                </div>

                <label htmlFor="lesson-answer" className={`${labelClass} mt-3`}>
                  Jawaban <span className="student-text-danger">*</span>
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
                <p id="lesson-answer-help" className="student-text-muted mt-1.5 text-[11px] leading-5">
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
                <p className="student-text-muted mt-2 text-center text-[11px] leading-5">
                  Jika jawaban salah, tombol Submit dapat digunakan lagi setelah hitung mundur 5
                  detik selesai.
                </p>
              </form>
            )}
          </div>

          {renderNavigation()}
        </div>
          </section>
        </>
      ) : null}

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
