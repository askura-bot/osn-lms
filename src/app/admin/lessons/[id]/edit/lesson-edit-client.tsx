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
      <div className="admin-card flex min-h-[24rem] flex-col items-center justify-center gap-3 rounded-2xl px-4 py-10 text-center">
        <Loader2
          className="h-6 w-6 animate-spin text-[color:var(--admin-accent)]"
          aria-hidden="true"
        />
        <div>
          <p className="admin-heading text-sm font-semibold">Memuat materi...</p>
          <p className="admin-text-muted mt-1 text-xs">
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
        <div className="admin-card mx-auto max-w-xl space-y-3 rounded-2xl p-5">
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
              className="admin-text-accent admin-hover-accent text-xs font-semibold transition-colors"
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
      className="admin-text-accent admin-hover-accent inline-flex items-center gap-1.5 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      Kembali ke Kurikulum
    </Link>
  );
}
