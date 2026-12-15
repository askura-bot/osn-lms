"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Trophy } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Alert, Button, FullPageLoader } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import {
  STUDENT_QUERY_STALE_TIME,
  studentLeaderboardKey,
} from "@/lib/student-query";

function rankClasses(rank: number): string {
  if (rank === 1) {
    return "bg-amber-100 text-amber-700 ring-1 ring-amber-200";
  }
  if (rank === 2) {
    return "bg-slate-200 text-slate-700 ring-1 ring-slate-300";
  }
  if (rank === 3) {
    return "bg-orange-100 text-orange-700 ring-1 ring-orange-200";
  }
  return "bg-slate-100 text-slate-600 ring-1 ring-slate-200";
}

export default function StudentLeaderboardPage() {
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

  const leaderboardQuery = useQuery({
    queryKey: studentLeaderboardKey,
    queryFn: () => api.student.leaderboard(),
    enabled,
    staleTime: STUDENT_QUERY_STALE_TIME,
  });

  if (!enabled) {
    return (
      <FullPageLoader
        label={needsOnboarding ? "Mengalihkan ke profil..." : "Menyiapkan leaderboard..."}
      />
    );
  }

  if (leaderboardQuery.isPending) {
    return <FullPageLoader label="Memuat leaderboard sekolah..." />;
  }

  if (leaderboardQuery.isError) {
    return (
      <main className="flex-1 md:overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
          <div className="space-y-4">
            <Alert tone="error">{getErrorMessage(leaderboardQuery.error)}</Alert>
            <Button
              variant="secondary"
              onClick={() => {
                void leaderboardQuery.refetch();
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

  const entries = [...leaderboardQuery.data.leaderboard].sort((a, b) => a.rank - b.rank);
  const currentEntry = entries.find((entry) => entry.user_id === user?.id);

  return (
    <main className="flex-1 md:overflow-y-auto">
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Peringkat Siswa
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Leaderboard Sekolah
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Peringkat siswa berdasarkan total poin di{" "}
              <span className="font-semibold text-slate-700">
                {user?.school_name ?? "sekolahmu"}
              </span>
              .
            </p>
          </div>
          {currentEntry ? (
            <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
                <Trophy className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
                  Peringkatmu
                </p>
                <p className="text-sm font-bold text-indigo-900">
                  #{currentEntry.rank} · {currentEntry.total_points} poin
                </p>
              </div>
            </div>
          ) : null}
        </div>

        {entries.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Trophy className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-bold text-slate-900">Belum ada peringkat</h2>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-500">
              Belum ada siswa yang menyelesaikan materi di sekolah ini.
            </p>
          </div>
        ) : (
          <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xl shadow-slate-900/[0.04]">
            <div className="grid grid-cols-[3rem_1fr_auto] items-center gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:grid-cols-[4rem_1fr_auto] sm:px-6">
              <span>Peringkat</span>
              <span>Siswa</span>
              <span className="text-right">Total Poin</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {entries.map((entry) => {
                const isCurrentUser = entry.user_id === user?.id;
                const displayName = entry.full_name ?? entry.username;
                return (
                  <li
                    key={entry.user_id}
                    className={`grid grid-cols-[3rem_1fr_auto] items-center gap-3 px-4 py-3.5 sm:grid-cols-[4rem_1fr_auto] sm:px-6 ${
                      isCurrentUser ? "bg-indigo-50/60" : ""
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold ${rankClasses(
                        entry.rank,
                      )}`}
                    >
                      {entry.rank}
                    </span>
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-600 sm:flex">
                        {displayName.charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 truncate text-sm font-semibold text-slate-800">
                          <span className="truncate">{displayName}</span>
                          {isCurrentUser ? (
                            <span className="shrink-0 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                              Kamu
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          @{entry.username}
                          {entry.class ? ` · Kelas ${entry.class}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-bold text-slate-900">{entry.total_points}</span>
                      <span className="ml-1 text-[11px] text-slate-500">poin</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </main>
  );
}
