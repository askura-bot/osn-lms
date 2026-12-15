"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2, RefreshCw } from "lucide-react";
import LessonEditor from "@/components/admin/lesson-editor";
import { Alert, Button } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";

export default function LessonEditClient({ lessonId }: { lessonId: string }) {
  const lessonQuery = useQuery({
    queryKey: ["admin", "lesson", lessonId],
    queryFn: () => api.admin.getLesson(lessonId),
    enabled: Boolean(lessonId),
  });

  if (!lessonId) {
    return (
      <div className="space-y-4">
        <BackLink />
        <Alert tone="error">ID materi tidak valid. Silakan pilih materi dari halaman kurikulum.</Alert>
      </div>
    );
  }

  if (lessonQuery.isPending) {
    return (
      <div className="flex min-h-[24rem] flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-10 text-center shadow-sm shadow-slate-900/[0.03]">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-slate-800">Memuat materi...</p>
          <p className="mt-1 text-xs text-slate-500">
            Menyiapkan editor materi, kunci jawaban, dan petunjuk.
          </p>
        </div>
      </div>
    );
  }

  if (lessonQuery.isError) {
    return (
      <div className="space-y-4">
        <BackLink />
        <div className="mx-auto max-w-xl space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-900/[0.03]">
          <Alert tone="error">{getErrorMessage(lessonQuery.error)}</Alert>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void lessonQuery.refetch();
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Coba lagi
            </Button>
            <Link
              href="/admin/curriculum"
              className="text-xs font-semibold text-indigo-600 transition hover:text-indigo-700"
            >
              Kembali ke Kurikulum
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!lessonQuery.data) {
    return (
      <div className="space-y-4">
        <BackLink />
        <Alert tone="error">Materi tidak ditemukan.</Alert>
      </div>
    );
  }

  return <LessonEditor key={lessonQuery.data.id} lesson={lessonQuery.data} />;
}

function BackLink() {
  return (
    <Link
      href="/admin/curriculum"
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      Kembali ke Kurikulum
    </Link>
  );
}
