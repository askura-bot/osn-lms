"use client";

import { useEffect } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Crown, Info, ListOrdered, Medal, RefreshCw, Trophy } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Alert, Button, FullPageLoader } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import {
  STUDENT_QUERY_STALE_TIME,
  studentLeaderboardKey,
} from "@/lib/student-query";
import type { LeaderboardEntry } from "@/lib/types";

function rankClasses(rank: number): string {
  if (rank === 1) {
    return "border border-amber-300/30 bg-gradient-to-br from-amber-300/20 to-amber-500/10 text-amber-200 shadow-[0_0_18px_-6px_rgba(251,191,36,0.55)]";
  }
  if (rank === 2) {
    return "border border-slate-300/20 bg-gradient-to-br from-slate-300/15 to-slate-500/10 text-slate-200";
  }
  if (rank === 3) {
    return "border border-orange-400/25 bg-gradient-to-br from-orange-400/20 to-orange-600/10 text-orange-200";
  }
  return "border border-white/10 bg-white/[0.05] text-slate-300";
}

function entryName(entry: LeaderboardEntry): string {
  return entry.full_name?.trim() || entry.username;
}

function entryInitial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "?";
}

function StudentAvatar({
  entry,
  size = "md",
}: {
  entry: LeaderboardEntry;
  size?: "sm" | "md" | "lg";
}) {
  const name = entryName(entry);
  const sizeClass =
    size === "lg"
      ? "h-16 w-16 text-xl sm:h-20 sm:w-20 sm:text-2xl"
      : size === "md"
        ? "h-12 w-12 text-base"
        : "h-9 w-9 text-xs";

  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-500/20 font-bold text-violet-200 ring-2 ring-white/15 ${sizeClass}`}
    >
      {entry.avatar_url ? (
        <Image
          src={entry.avatar_url}
          alt={`Foto profil ${name}`}
          width={96}
          height={96}
          unoptimized
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{entryInitial(name)}</span>
      )}
    </span>
  );
}

function PodiumCard({
  entry,
  isCurrentUser,
}: {
  entry: LeaderboardEntry;
  isCurrentUser: boolean;
}) {
  const name = entryName(entry);
  const isFirst = entry.rank === 1;
  const toneClass = isFirst
    ? "student-podium-first"
    : entry.rank === 2
      ? "student-podium-second"
      : "student-podium-third";
  const badgeClass = isFirst
    ? "bg-gradient-to-r from-amber-300 to-yellow-500 text-slate-950 shadow-amber-500/30"
    : entry.rank === 2
      ? "bg-gradient-to-r from-slate-200 to-slate-400 text-slate-950 shadow-slate-400/20"
      : "bg-gradient-to-r from-orange-300 to-amber-600 text-slate-950 shadow-orange-500/20";
  const orderClass =
    entry.rank === 1
      ? "order-1 sm:order-2 sm:pt-7"
      : entry.rank === 2
        ? "order-2 sm:order-1 sm:pt-3"
        : "order-3 sm:order-3";
  const Icon = isFirst ? Crown : Medal;

  return (
    <article
      aria-label={`Peringkat ${entry.rank}: ${name}`}
      className={`relative flex flex-col items-center rounded-2xl px-4 pb-5 pt-4 text-center ${toneClass} ${orderClass} ${
        isCurrentUser ? "outline outline-2 outline-violet-400 outline-offset-2" : ""
      }`}
    >
      <span
        className={`absolute -top-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-lg ${badgeClass}`}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        Peringkat {entry.rank}
      </span>

      <div className="mt-4">
        <StudentAvatar entry={entry} size="lg" />
      </div>

      <p className="mt-3 flex max-w-full items-center justify-center gap-1.5 text-sm font-bold text-white">
        <span className="truncate">{name}</span>
        {isCurrentUser ? (
          <span className="shrink-0 rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold text-violet-200 ring-1 ring-violet-400/30">
            Kamu
          </span>
        ) : null}
      </p>
      <p className="mt-0.5 max-w-full truncate text-[11px] text-slate-400">
        @{entry.username}
        {entry.class ? ` · Kelas ${entry.class}` : ""}
      </p>

      <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-xs font-bold text-slate-100">
        <Trophy className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
        {entry.total_points} poin
      </span>
    </article>
  );
}

export default function StudentLeaderboardClient() {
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
        <div className="mx-auto w-full max-w-4xl px-4 pb-10 pt-4 sm:px-6 md:pt-3">
          <div className="student-glass space-y-4 rounded-2xl p-5">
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
  const topEntries = entries.filter((entry) => entry.rank >= 1 && entry.rank <= 3);
  const currentEntry = entries.find((entry) => entry.user_id === user?.id);
  const schoolName = user?.school_name ?? "sekolahmu";

  return (
    <main className="flex-1 md:overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-4 sm:px-6 sm:pb-10 md:pt-3">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">
              Peringkat Siswa
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Leaderboard Sekolah
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Peringkat siswa berdasarkan total poin di{" "}
              <span className="font-semibold text-slate-200">{schoolName}</span>. Hanya siswa
              aktif dari sekolahmu yang ditampilkan.
            </p>
          </div>
          {currentEntry ? (
            <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-violet-400/25 bg-[rgba(124,58,237,0.12)] px-4 py-3 shadow-lg shadow-violet-950/30 backdrop-blur-md">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-purple-500 text-white shadow-lg shadow-violet-900/40 ring-1 ring-white/15">
                <Trophy className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-violet-300">
                  Peringkatmu
                </p>
                <p className="text-sm font-bold text-white">
                  #{currentEntry.rank} · {currentEntry.total_points} poin
                </p>
              </div>
            </div>
          ) : null}
        </div>

        {entries.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-white/10 bg-white/[0.03] px-6 py-12 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/20">
              <Trophy className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-bold text-white">Belum ada peringkat</h2>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-400">
              Belum ada siswa yang melengkapi profil dan menyelesaikan materi di sekolah ini.
            </p>
          </div>
        ) : (
          <>
            <section aria-label="Tiga peringkat teratas" className="mt-8">
              <div className="grid gap-4 pt-4 sm:grid-cols-3 sm:items-end sm:gap-5">
                {topEntries.map((entry) => (
                  <PodiumCard
                    key={entry.user_id}
                    entry={entry}
                    isCurrentUser={entry.user_id === user?.id}
                  />
                ))}
              </div>
            </section>

            <section
              aria-labelledby="leaderboard-table-title"
              className="student-glass mt-8 overflow-hidden rounded-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] bg-white/[0.03] px-4 py-3.5 sm:px-6">
                <div>
                  <h2
                    id="leaderboard-table-title"
                    className="text-sm font-bold tracking-tight text-white"
                  >
                    Peringkat Lengkap
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {entries.length} siswa terdaftar di leaderboard sekolah ini
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-slate-300">
                  <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
                  Urut peringkat
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left">
                  <caption className="sr-only">
                    Tabel peringkat lengkap siswa di sekolah {schoolName}
                  </caption>
                  <thead>
                    <tr className="border-b border-white/[0.06] bg-white/[0.02] text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      <th scope="col" className="w-24 px-4 py-3 sm:px-6">
                        Peringkat
                      </th>
                      <th scope="col" className="w-24 px-3 py-3">
                        Foto Profil
                      </th>
                      <th scope="col" className="px-3 py-3">
                        Nama Lengkap
                      </th>
                      <th scope="col" className="px-3 py-3">
                        Username
                      </th>
                      <th scope="col" className="w-20 px-3 py-3">
                        Kelas
                      </th>
                      <th scope="col" className="w-32 px-4 py-3 text-right sm:px-6">
                        Total Poin
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {entries.map((entry) => {
                      const isCurrentUser = entry.user_id === user?.id;
                      const name = entryName(entry);
                      return (
                        <tr
                          key={entry.user_id}
                          className={
                            isCurrentUser
                              ? "bg-violet-500/[0.12] transition-colors hover:bg-violet-500/[0.16]"
                              : "transition-colors hover:bg-white/[0.04]"
                          }
                        >
                          <td className="px-4 py-3.5 sm:px-6">
                            <span
                              className={`inline-flex h-9 min-w-9 items-center justify-center rounded-xl px-2 text-sm font-bold ${rankClasses(
                                entry.rank,
                              )}`}
                            >
                              {entry.rank}
                            </span>
                          </td>
                          <td className="px-3 py-3.5">
                            <StudentAvatar entry={entry} size="sm" />
                          </td>
                          <td className="px-3 py-3.5">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="truncate text-sm font-semibold text-slate-100">
                                {name}
                              </span>
                              {isCurrentUser ? (
                                <span className="shrink-0 rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold text-violet-200 ring-1 ring-violet-400/30">
                                  Kamu
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 text-sm text-slate-400">
                            <span className="break-all">@{entry.username}</span>
                          </td>
                          <td className="px-3 py-3.5 text-sm font-medium text-slate-300">
                            {entry.class ?? "—"}
                          </td>
                          <td className="px-4 py-3.5 text-right sm:px-6">
                            <span className="text-sm font-bold text-white">
                              {entry.total_points}
                            </span>
                            <span className="ml-1 text-[11px] text-slate-400">poin</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        <section
          aria-labelledby="leaderboard-rules-title"
          className="mt-6 rounded-2xl border border-violet-400/15 bg-[rgba(22,24,42,0.62)] p-4 shadow-2xl shadow-black/20 backdrop-blur-md sm:p-5"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/20">
              <Info className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="leaderboard-rules-title"
                className="text-sm font-bold tracking-tight text-white"
              >
                Aturan Sistem Poin &amp; Tie-Breaker
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-5 text-slate-300 sm:text-sm sm:leading-6">
                <li>
                  Poin tiap materi dihitung dengan rumus{" "}
                  <span className="rounded border border-violet-400/20 bg-violet-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-violet-200 sm:text-xs">
                    max(1, (1 + total petunjuk) - petunjuk dibuka)
                  </span>
                  . Setiap petunjuk yang dibuka mengurangi 1 poin, dengan poin minimal 1.
                </li>
                <li>
                  Poin disimpan permanen sebagai snapshot saat materi pertama kali diselesaikan,
                  sehingga tidak berubah jika Guru/Tentor mengubah jumlah petunjuk di kemudian
                  hari.
                </li>
                <li>
                  Leaderboard bersifat terisolasi per sekolah dan hanya menampilkan siswa
                  berstatus aktif dengan profil lengkap.
                </li>
                <li>
                  Jika total poin sama, peringkat diurutkan berdasarkan{" "}
                  <span className="font-semibold text-slate-100">
                    abjad username dari A ke Z
                  </span>{" "}
                  (ascending).
                </li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
