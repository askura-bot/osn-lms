"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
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

function countLessons(category: TreeCategory): number {
  return category.subcategories.reduce((total, subcategory) => total + subcategory.lessons.length, 0);
}

export default function StudentLearnClient() {
  const router = useRouter();
  const { status, user } = useAuth();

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
        <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
          <div className="space-y-4">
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

  return (
    <main className="flex-1 md:overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Ruang Belajar
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Materi Belajar
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Pilih bidang dan sub-bidang untuk mulai belajar. Materi yang sudah selesai ditandai
              dengan ikon centang hijau.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm lg:w-80">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
                Progres Materi
              </span>
              <span className="text-xs font-bold text-indigo-700">
                {solvedLessons}/{totalLessons} selesai
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-sky-500 transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>{progressPercent}% materi selesai</span>
              <span>{user?.total_points ?? 0} poin terkumpul</span>
            </div>
          </div>
        </div>

        {categories.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <BookOpen className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-bold text-slate-900">Belum ada materi belajar</h2>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-500">
              Guru/Tentor belum menerbitkan materi untuk sekolahmu. Silakan kembali lagi nanti.
            </p>
          </div>
        ) : (
          <div className="mt-8 space-y-5">
            {categories.map((category, categoryIndex) => {
              const subcategories = [...category.subcategories].sort(
                (a, b) => a.order_index - b.order_index,
              );
              const lessonTotal = countLessons(category);
              return (
                <section
                  key={category.id}
                  className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xl shadow-slate-900/[0.03]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-indigo-50/70 via-white to-sky-50/50 px-5 py-4 sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-md shadow-indigo-600/20">
                        {String(category.order_index ?? categoryIndex + 1).padStart(2, "0")}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                          Bidang {categoryIndex + 1}
                        </p>
                        <h2 className="truncate text-lg font-bold tracking-tight text-slate-900">
                          {category.title}
                        </h2>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                      {subcategories.length} sub-bidang
                      <span className="text-slate-300">·</span>
                      {lessonTotal} materi
                    </span>
                  </div>

                  {subcategories.length === 0 ? (
                    <p className="px-5 py-5 text-sm text-slate-500 sm:px-6">
                      Belum ada sub-bidang pada bidang ini.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {subcategories.map((subcategory, subcategoryIndex) => {
                        const lessons = [...subcategory.lessons].sort(
                          (a, b) => a.order_index - b.order_index,
                        );
                        return (
                          <div key={subcategory.id} className="px-5 py-4 sm:px-6 sm:py-5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-[11px] font-bold text-indigo-600">
                                {subcategoryIndex + 1}
                              </span>
                              <h3 className="text-sm font-bold text-slate-800">{subcategory.title}</h3>
                              <span className="text-xs text-slate-400">
                                · {lessons.length} materi
                              </span>
                            </div>

                            {lessons.length === 0 ? (
                              <p className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-3 text-xs text-slate-500">
                                Belum ada materi pada sub-bidang ini.
                              </p>
                            ) : (
                              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                                {lessons.map((lesson) => (
                                  <li key={lesson.id}>
                                    <Link
                                      href={`/student/learn/${lesson.id}`}
                                      className={`group flex items-center gap-3 rounded-xl border px-3.5 py-3 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                                        lesson.is_solved
                                          ? "border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50"
                                          : "border-slate-200 bg-white hover:border-indigo-200 hover:bg-indigo-50/40"
                                      }`}
                                    >
                                      <span
                                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                          lesson.is_solved
                                            ? "bg-emerald-100 text-emerald-600"
                                            : "bg-indigo-50 text-indigo-600"
                                        }`}
                                      >
                                        {lesson.is_solved ? (
                                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                        ) : (
                                          <BookOpen className="h-4 w-4" aria-hidden="true" />
                                        )}
                                      </span>
                                      <span className="min-w-0 flex-1">
                                        <span
                                          className={`block truncate text-sm font-semibold transition ${
                                            lesson.is_solved
                                              ? "text-emerald-900"
                                              : "text-slate-800 group-hover:text-indigo-700"
                                          }`}
                                        >
                                          {lesson.title}
                                        </span>
                                        <span
                                          className={`mt-0.5 block text-[11px] font-medium ${
                                            lesson.is_solved
                                              ? "text-emerald-700"
                                              : "text-slate-500"
                                          }`}
                                        >
                                          {lesson.is_solved
                                            ? "Sudah selesai"
                                            : "Belum dikerjakan"}
                                        </span>
                                      </span>
                                      <ArrowRight
                                        className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600"
                                        aria-hidden="true"
                                      />
                                    </Link>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
