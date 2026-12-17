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
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-50 font-bold text-indigo-600 ring-2 ring-white ${sizeClass}`}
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
    ? "border-amber-200 bg-gradient-to-b from-amber-50 to-white"
    : entry.rank === 2
      ? "border-slate-200 bg-gradient-to-b from-slate-100/80 to-white"
      : "border-orange-200 bg-gradient-to-b from-orange-50 to-white";
  const badgeClass = isFirst
    ? "bg-amber-500 text-white"
    : entry.rank === 2
      ? "bg-slate-400 text-white"
      : "bg-orange-400 text-white";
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
      className={`relative flex flex-col items-center rounded-2xl border px-4 pb-5 pt-4 text-center shadow-sm ${toneClass} ${orderClass} ${
        isCurrentUser ? "ring-2 ring-indigo-400 ring-offset-2 ring-offset-white" : ""
      }`}
    >
      <span
        className={`absolute -top-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-sm ${badgeClass}`}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        Peringkat {entry.rank}
      </span>

      <div className="mt-4">
        <StudentAvatar entry={entry} size="lg" />
      </div>

      <p className="mt-3 flex max-w-full items-center justify-center gap-1.5 text-sm font-bold text-slate-900">
        <span className="truncate">{name}</span>
        {isCurrentUser ? (
          <span className="shrink-0 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
            Kamu
          </span>
        ) : null}
      </p>
      <p className="mt-0.5 max-w-full truncate text-[11px] text-slate-500">
        @{entry.username}
        {entry.class ? ` · Kelas ${entry.class}` : ""}
      </p>

      <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-800 ring-1 ring-slate-200">
        <Trophy className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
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
  const topEntries = entries.filter((entry) => entry.rank >= 1 && entry.rank <= 3);
  const currentEntry = entries.find((entry) => entry.user_id === user?.id);
  const schoolName = user?.school_name ?? "sekolahmu";

  return (
    <main className="flex-1 md:overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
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
              <span className="font-semibold text-slate-700">{schoolName}</span>. Hanya siswa
              aktif dari sekolahmu yang ditampilkan.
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
              className="mt-8 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xl shadow-slate-900/[0.04]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3.5 sm:px-6">
                <div>
                  <h2
                    id="leaderboard-table-title"
                    className="text-sm font-bold tracking-tight text-slate-900"
                  >
                    Peringkat Lengkap
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {entries.length} siswa terdaftar di leaderboard sekolah ini
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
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
                    <tr className="border-b border-slate-100 bg-white text-[10px] font-semibold uppercase tracking-wider text-slate-500">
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
                  <tbody className="divide-y divide-slate-100">
                    {entries.map((entry) => {
                      const isCurrentUser = entry.user_id === user?.id;
                      const name = entryName(entry);
                      return (
                        <tr
                          key={entry.user_id}
                          className={isCurrentUser ? "bg-indigo-50/70" : "hover:bg-slate-50/70"}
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
                              <span className="truncate text-sm font-semibold text-slate-800">
                                {name}
                              </span>
                              {isCurrentUser ? (
                                <span className="shrink-0 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                  Kamu
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 text-sm text-slate-600">
                            <span className="break-all">@{entry.username}</span>
                          </td>
                          <td className="px-3 py-3.5 text-sm font-medium text-slate-600">
                            {entry.class ?? "—"}
                          </td>
                          <td className="px-4 py-3.5 text-right sm:px-6">
                            <span className="text-sm font-bold text-slate-900">
                              {entry.total_points}
                            </span>
                            <span className="ml-1 text-[11px] text-slate-500">poin</span>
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
          className="mt-6 rounded-2xl border border-indigo-200/70 bg-indigo-50/40 p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
              <Info className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="leaderboard-rules-title"
                className="text-sm font-bold tracking-tight text-slate-900"
              >
                Aturan Sistem Poin &amp; Tie-Breaker
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-5 text-slate-600 sm:text-sm sm:leading-6">
                <li>
                  Poin tiap materi dihitung dengan rumus{" "}
                  <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-100 sm:text-xs">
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
                  <span className="font-semibold text-slate-800">abjad username dari A ke Z</span>{" "}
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
