"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { LessonRoom } from "@/components/student/lesson-room";
import { Alert, Button, FullPageLoader } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import {
  STUDENT_QUERY_STALE_TIME,
  studentLessonKey,
} from "@/lib/student-query";

export default function LessonRoomClient({ lessonId }: { lessonId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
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

  const lessonQuery = useQuery({
    queryKey: studentLessonKey(lessonId),
    queryFn: () => api.student.lesson(lessonId),
    enabled,
    staleTime: STUDENT_QUERY_STALE_TIME,
  });

  const currentLesson = lessonQuery.data;
  const currentLessonId = currentLesson?.id;
  const prevLessonId = currentLesson?.prev_lesson_id ?? null;
  const nextLessonId = currentLesson?.next_lesson_id ?? null;

  useEffect(() => {
    if (!currentLessonId) {
      return;
    }
    for (const neighborId of [nextLessonId, prevLessonId]) {
      if (!neighborId || neighborId === currentLessonId) {
        continue;
      }
      void queryClient.prefetchQuery({
        queryKey: studentLessonKey(neighborId),
        queryFn: () => api.student.lesson(neighborId),
        staleTime: STUDENT_QUERY_STALE_TIME,
      });
    }
  }, [currentLessonId, prevLessonId, nextLessonId, queryClient]);

  if (!enabled) {
    return (
      <FullPageLoader
        label={needsOnboarding ? "Mengalihkan ke profil..." : "Memeriksa akses siswa..."}
      />
    );
  }

  if (lessonQuery.isPending) {
    return <FullPageLoader label="Memuat materi..." />;
  }

  if (lessonQuery.isError) {
    return (
      <main className="flex-1 md:overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 pb-10 pt-4 sm:px-6 md:pt-3">
          <Link
            href="/student/learn"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 transition hover:text-violet-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Kembali ke Daftar Materi
          </Link>
          <div className="student-glass mt-5 space-y-4 rounded-2xl p-5">
            <Alert tone="error">{getErrorMessage(lessonQuery.error)}</Alert>
            <Button
              variant="secondary"
              onClick={() => {
                void lessonQuery.refetch();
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

  if (!currentLesson) {
    return (
      <main className="flex-1 md:overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 pb-10 pt-4 sm:px-6 md:pt-3">
          <Link
            href="/student/learn"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 transition hover:text-violet-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Kembali ke Daftar Materi
          </Link>
          <div className="student-glass mt-5 rounded-2xl p-5">
            <Alert tone="error">Materi tidak ditemukan.</Alert>
          </div>
        </div>
      </main>
    );
  }

  return (
    <LessonRoom
      key={currentLesson.id}
      lessonId={currentLesson.id}
      lesson={currentLesson}
    />
  );
}
