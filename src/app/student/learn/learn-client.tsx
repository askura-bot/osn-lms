"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronsDown,
  ChevronsUp,
  RefreshCw,
  Trophy,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Alert, Button, FullPageLoader } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import {
  STUDENT_QUERY_STALE_TIME,
  studentTreeKey,
} from "@/lib/student-query";
import type { TreeCategory } from "@/lib/types";

const COLLAPSE_STORAGE_PREFIX = "osn-lms:student-curriculum-collapse:";

interface CollapseState {
  categories: Set<string>;
  subcategories: Set<string>;
}

function countLessons(category: TreeCategory): number {
  return category.subcategories.reduce((total, subcategory) => total + subcategory.lessons.length, 0);
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

function readCollapseState(userId: string): CollapseState {
  const empty: CollapseState = {
    categories: new Set<string>(),
    subcategories: new Set<string>(),
  };
  if (!userId || typeof window === "undefined") {
    return empty;
  }
  try {
    const raw = window.localStorage.getItem(`${COLLAPSE_STORAGE_PREFIX}${userId}`);
    if (!raw) {
      return empty;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return empty;
    }
    const record = parsed as Record<string, unknown>;
    return {
      categories: new Set(readStringArray(record.categories)),
      subcategories: new Set(readStringArray(record.subcategories)),
    };
  } catch {
    // localStorage tidak tersedia atau data rusak: pakai state default (semua terbuka).
    return empty;
  }
}

function toggleInSet(current: Set<string>, id: string): Set<string> {
  const next = new Set(current);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  return next;
}

export default function StudentLearnClient() {
  const router = useRouter();
  const { status, user } = useAuth();
  const userId = user?.id ?? "";

  const needsOnboarding =
    status === "authenticated" &&
    user?.role === "student" &&
    user.status === "approved" &&
    !user.is_profile_completed;

  const enabled =
    status === "authenticated" &&
    user?.role === "student" &&
    user.status === "approved" &&
    user.is_profile_completed;

  useEffect(() => {
    if (needsOnboarding) {
      router.replace("/student/profile");
    }
  }, [needsOnboarding, router]);

  const treeQuery = useQuery({
    queryKey: studentTreeKey,
    queryFn: () => api.student.tree(),
    enabled,
    staleTime: STUDENT_QUERY_STALE_TIME,
  });

  if (!enabled) {
    return (
      <FullPageLoader
        label={needsOnboarding ? "Mengalihkan ke profil..." : "Menyiapkan materi belajarmu..."}
      />
    );
  }

  if (treeQuery.isPending) {
    return <FullPageLoader label="Memuat daftar materi..." />;
  }

  if (treeQuery.isError) {
    return (
      <main className="flex-1 md:overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-4 pb-10 pt-4 sm:px-6 md:pt-3">
          <div className="student-glass space-y-4 rounded-2xl p-5">
            <Alert tone="error">{getErrorMessage(treeQuery.error)}</Alert>
            <Button
              variant="secondary"
              onClick={() => {
                void treeQuery.refetch();
              }}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Coba Lagi
            </Button>
          </div>
        </div>
      </main>
    );
  }

  const categories = [...treeQuery.data.categories].sort((a, b) => a.order_index - b.order_index);
  const allLessons = categories.flatMap((category) =>
    category.subcategories.flatMap((subcategory) => subcategory.lessons),
  );
  const totalLessons = allLessons.length;
  const solvedLessons = allLessons.filter((lesson) => lesson.is_solved).length;
  const progressPercent = totalLessons === 0 ? 0 : Math.round((solvedLessons / totalLessons) * 100);

  const username = user?.username ?? "Siswa";

  return (
    <main className="flex-1 md:overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-4 sm:px-6 sm:pb-10 md:pt-3">
        <section
          aria-labelledby="student-greeting"
          className="student-glass relative overflow-hidden rounded-3xl p-5 shadow-[0_30px_80px_-40px_rgba(124,58,237,0.55)] sm:p-6 lg:p-8"
        >
          <div
            className="pointer-events-none absolute -left-16 -top-24 h-64 w-64 rounded-full bg-violet-600/25 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-28 right-0 h-56 w-56 rounded-full bg-fuchsia-500/15 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-8">
            <div className="min-w-0">
              <h1
                id="student-greeting"
                className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
              >
                Selamat Datang,{" "}
                <span className="bg-gradient-to-r from-violet-300 via-purple-200 to-fuchsia-200 bg-clip-text text-transparent">
                  {username}
                </span>
              </h1>
              <figure className="mt-4 border-l-2 border-violet-400/40 pl-4">
                <blockquote className="text-sm italic leading-6 text-slate-300 sm:text-[15px] sm:leading-7">
                  {"Gagal? Tidak apa-apa jika gagal... Justru karena kegagalanlah umat manusia mampu berevolusi!"}
                </blockquote>
                <figcaption className="mt-2 text-xs font-semibold tracking-wide text-violet-200/80">
                  — Nikola Tesla
                </figcaption>
              </figure>
            </div>

            <div className="student-glass-inset flex w-full min-w-0 flex-col gap-2.5 rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Trophy className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  Progres Materi
                </span>
                <span className="shrink-0 text-xs font-bold text-violet-200">
                  {solvedLessons}/{totalLessons} selesai
                </span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-white/[0.06] ring-1 ring-white/5"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPercent}
                aria-label="Progres materi belajar"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-600 to-purple-500 shadow-[0_0_14px_rgba(168,85,247,0.65)] transition-all duration-500 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-3 text-[11px] text-slate-400">
                <span>{progressPercent}% materi selesai</span>
                <span>{user?.total_points ?? 0} poin terkumpul</span>
              </div>
            </div>
          </div>
        </section>

        {categories.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-white/10 bg-white/[0.03] px-6 py-12 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/20">
              <BookOpen className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-bold text-white">Belum ada materi belajar</h2>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-400">
              Guru/Tentor belum menerbitkan materi untuk sekolahmu. Silakan kembali lagi nanti.
            </p>
          </div>
        ) : (
          <CurriculumTree
            key={userId}
            userId={userId}
            categories={categories}
            totalLessons={totalLessons}
          />
        )}
      </div>
    </main>
  );
}

function CurriculumTree({
  userId,
  categories,
  totalLessons,
}: {
  userId: string;
  categories: TreeCategory[];
  totalLessons: number;
}) {
  const [collapseState, setCollapseState] = useState<CollapseState>(() =>
    readCollapseState(userId),
  );

  // Simpan preferensi collapse per user setelah state berubah.
  useEffect(() => {
    if (!userId) {
      return;
    }
    try {
      window.localStorage.setItem(
        `${COLLAPSE_STORAGE_PREFIX}${userId}`,
        JSON.stringify({
          categories: Array.from(collapseState.categories),
          subcategories: Array.from(collapseState.subcategories),
        }),
      );
    } catch {
      // Abaikan kegagalan penyimpanan (mode privat / kuota penuh).
    }
  }, [collapseState, userId]);

  const collapsedCategories = collapseState.categories;
  const collapsedSubcategories = collapseState.subcategories;

  function toggleCategory(categoryId: string) {
    setCollapseState((current) => ({
      ...current,
      categories: toggleInSet(current.categories, categoryId),
    }));
  }

  function toggleSubcategory(subcategoryId: string) {
    setCollapseState((current) => ({
      ...current,
      subcategories: toggleInSet(current.subcategories, subcategoryId),
    }));
  }

  function expandAll() {
    setCollapseState({
      categories: new Set<string>(),
      subcategories: new Set<string>(),
    });
  }

  function collapseAll() {
    setCollapseState({
      categories: new Set(categories.map((category) => category.id)),
      subcategories: new Set(
        categories.flatMap((category) =>
          category.subcategories.map((subcategory) => subcategory.id),
        ),
      ),
    });
  }

  return (
    <div className="mt-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold tracking-tight text-white">Pohon Kurikulum</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {categories.length} bidang · {totalLessons} materi · klik judul untuk membuka atau
            menutup
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={expandAll}>
            <ChevronsUp className="h-3.5 w-3.5" aria-hidden="true" />
            Buka Semua
          </Button>
          <Button variant="secondary" size="sm" onClick={collapseAll}>
            <ChevronsDown className="h-3.5 w-3.5" aria-hidden="true" />
            Tutup Semua
          </Button>
        </div>
      </div>

      <div className="mt-5 space-y-5">
        {categories.map((category, categoryIndex) => {
          const subcategories = [...category.subcategories].sort(
            (a, b) => a.order_index - b.order_index,
          );
          const lessonTotal = countLessons(category);
          const categorySolved = subcategories.reduce(
            (total, subcategory) =>
              total + subcategory.lessons.filter((lesson) => lesson.is_solved).length,
            0,
          );
          const categoryCollapsed = collapsedCategories.has(category.id);
          const categoryPanelId = `category-panel-${category.id}`;

          return (
            <section key={category.id} className="student-glass overflow-hidden rounded-2xl">
              <div
                className={`bg-gradient-to-r from-violet-500/[0.12] via-transparent to-indigo-500/[0.08] ${
                  categoryCollapsed ? "" : "border-b border-white/[0.06]"
                }`}
              >
                <button
                  type="button"
                  aria-expanded={!categoryCollapsed}
                  aria-controls={categoryPanelId}
                  onClick={() => toggleCategory(category.id)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition hover:bg-white/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-violet-400 sm:px-6"
                >
                  <span className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-purple-500 text-sm font-bold text-white shadow-lg shadow-violet-900/40 ring-1 ring-white/15">
                      {String(category.order_index ?? categoryIndex + 1).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-violet-300">
                        Bidang {categoryIndex + 1}
                      </span>
                      <span className="block truncate text-base font-bold tracking-tight text-white sm:text-lg">
                        {category.title}
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${
                            lessonTotal > 0 && categorySolved === lessonTotal
                              ? "border-emerald-400/30 bg-emerald-400/15 text-emerald-200"
                              : "border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-200"
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          {categorySolved}/{lessonTotal} selesai
                        </span>
                        <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-slate-300">
                          {subcategories.length} sub-bidang
                        </span>
                        <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-slate-300">
                          {lessonTotal} materi
                        </span>
                      </span>
                    </span>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-300">
                      <ChevronDown
                        className={`student-chevron h-4 w-4 transition-transform duration-300 ease-out ${
                          categoryCollapsed ? "-rotate-90" : "rotate-0"
                        }`}
                        aria-hidden="true"
                      />
                    </span>
                  </span>
                </button>
              </div>

              <div
                id={categoryPanelId}
                className={`student-collapse grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                  categoryCollapsed
                    ? "grid-rows-[0fr] opacity-0"
                    : "grid-rows-[1fr] opacity-100"
                }`}
                inert={categoryCollapsed ? true : undefined}
              >
                <div className="min-h-0 overflow-hidden">
                  {subcategories.length === 0 ? (
                    <p className="px-5 py-5 text-sm text-slate-400 sm:px-6">
                      Belum ada sub-bidang pada bidang ini.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {subcategories.map((subcategory, subcategoryIndex) => {
                        const lessons = [...subcategory.lessons].sort(
                          (a, b) => a.order_index - b.order_index,
                        );
                        const subcategorySolved = lessons.filter(
                          (lesson) => lesson.is_solved,
                        ).length;
                        const subcategoryCollapsed = collapsedSubcategories.has(
                          subcategory.id,
                        );
                        const subcategoryPanelId = `subcategory-panel-${subcategory.id}`;
                        const allSubcategoryLessonsSolved =
                          lessons.length > 0 && subcategorySolved === lessons.length;

                        return (
                          <div key={subcategory.id} className="px-4 py-3.5 sm:px-6 sm:py-4">
                            <button
                              type="button"
                              aria-expanded={!subcategoryCollapsed}
                              aria-controls={subcategoryPanelId}
                              onClick={() => toggleSubcategory(subcategory.id)}
                              className="flex w-full items-center gap-3 rounded-xl border border-transparent px-1 py-1 text-left transition hover:border-white/[0.06] hover:bg-white/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
                            >
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ring-1 ${
                                  allSubcategoryLessonsSolved
                                    ? "bg-emerald-400/15 text-emerald-200 ring-emerald-400/25"
                                    : "bg-violet-500/15 text-violet-200 ring-violet-400/20"
                                }`}
                              >
                                {subcategoryIndex + 1}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-bold text-slate-100">
                                  {subcategory.title}
                                </span>
                                <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-semibold ${
                                      allSubcategoryLessonsSolved
                                        ? "border-emerald-400/30 bg-emerald-400/15 text-emerald-200"
                                        : "border-white/10 bg-white/[0.04] text-slate-300"
                                    }`}
                                  >
                                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                    {subcategorySolved}/{lessons.length} selesai
                                  </span>
                                  <span>{lessons.length} materi</span>
                                </span>
                              </span>
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-300">
                                <ChevronDown
                                  className={`student-chevron h-4 w-4 transition-transform duration-300 ease-out ${
                                    subcategoryCollapsed ? "-rotate-90" : "rotate-0"
                                  }`}
                                  aria-hidden="true"
                                />
                              </span>
                            </button>

                            <div
                              id={subcategoryPanelId}
                              className={`student-collapse grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                                subcategoryCollapsed
                                  ? "grid-rows-[0fr] opacity-0"
                                  : "grid-rows-[1fr] opacity-100"
                              }`}
                              inert={subcategoryCollapsed ? true : undefined}
                            >
                              <div className="min-h-0 overflow-hidden">
                                <div className="pt-3">
                                  {lessons.length === 0 ? (
                                    <p className="rounded-xl border border-dashed border-white/10 bg-white/[0.03] px-3 py-3 text-xs text-slate-400">
                                      Belum ada materi pada sub-bidang ini.
                                    </p>
                                  ) : (
                                    <ul className="grid gap-2 pb-1 sm:grid-cols-2">
                                      {lessons.map((lesson) => (
                                        <li key={lesson.id}>
                                          <Link
                                            href={`/student/learn/${lesson.id}`}
                                            className={`group flex items-center gap-3 rounded-xl border px-3.5 py-3 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ${
                                              lesson.is_solved
                                                ? "border-emerald-400/20 bg-emerald-400/[0.07] hover:border-emerald-300/35 hover:bg-emerald-400/[0.12]"
                                                : "border-white/[0.06] bg-[rgba(32,35,58,0.55)] hover:border-violet-400/30 hover:bg-violet-500/[0.08]"
                                            }`}
                                          >
                                            <span
                                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${
                                                lesson.is_solved
                                                  ? "bg-emerald-400/15 text-emerald-300 ring-emerald-400/25"
                                                  : "bg-violet-500/15 text-violet-300 ring-violet-400/20"
                                              }`}
                                            >
                                              {lesson.is_solved ? (
                                                <CheckCircle2
                                                  className="h-4 w-4"
                                                  aria-hidden="true"
                                                />
                                              ) : (
                                                <BookOpen
                                                  className="h-4 w-4"
                                                  aria-hidden="true"
                                                />
                                              )}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                              <span
                                                className={`block truncate text-sm font-semibold transition ${
                                                  lesson.is_solved
                                                    ? "text-emerald-100"
                                                    : "text-slate-100 group-hover:text-violet-100"
                                                }`}
                                              >
                                                {lesson.title}
                                              </span>
                                              <span
                                                className={`mt-0.5 block text-[11px] font-medium ${
                                                  lesson.is_solved
                                                    ? "text-emerald-300/85"
                                                    : "text-slate-400"
                                                }`}
                                              >
                                                {lesson.is_solved
                                                  ? "Sudah selesai"
                                                  : "Belum dikerjakan"}
                                              </span>
                                            </span>
                                            <ArrowRight
                                              className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-violet-300"
                                              aria-hidden="true"
                                            />
                                          </Link>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
