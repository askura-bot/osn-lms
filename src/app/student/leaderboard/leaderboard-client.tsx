"use client";

import { useEffect } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Crown, Info, RefreshCw, Trophy, UserRound } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Alert, Button, FullPageLoader } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import {
  STUDENT_QUERY_STALE_TIME,
  studentLeaderboardKey,
} from "@/lib/student-query";
import type { LeaderboardEntry } from "@/lib/types";

type PodiumPlace = 1 | 2 | 3;

const PODIUM_PLACES: readonly PodiumPlace[] = [1, 2, 3];

function rankClasses(rank: number): string {
  if (rank === 1) {
    return "student-rank-1";
  }
  if (rank === 2) {
    return "student-rank-2";
  }
  if (rank === 3) {
    return "student-rank-3";
  }
  return "student-rank-default";
}

function entryName(entry: LeaderboardEntry): string {
  return entry.full_name?.trim() || entry.username;
}

function entryInitial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "?";
}

function TableAvatar({ entry }: { entry: LeaderboardEntry }) {
  const name = entryName(entry);

  return (
    <span className="student-avatar-chip flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold">
      {entry.avatar_url ? (
        <Image
          src={entry.avatar_url}
          alt={`Foto profil ${name}`}
          width={72}
          height={72}
          unoptimized
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{entryInitial(name)}</span>
      )}
    </span>
  );
}

function PodiumAvatar({
  entry,
  place,
  isCurrentUser,
}: {
  entry: LeaderboardEntry | null;
  place: PodiumPlace;
  isCurrentUser: boolean;
}) {
  const name = entry ? entryName(entry) : "";
  const sizeClass =
    place === 1
      ? "h-24 w-24 text-2xl sm:h-28 sm:w-28 sm:text-3xl md:h-32 md:w-32 md:text-4xl"
      : "h-20 w-20 text-2xl sm:h-24 sm:w-24 sm:text-3xl";

  return (
    <div
      className={`student-podium-avatar student-podium-place-${place} ${
        entry ? "" : "student-podium-avatar--empty"
      } ${isCurrentUser ? "student-podium-avatar--current" : ""}`}
    >
      {place === 1 && entry ? (
        <Crown
          className="student-podium-crown absolute -top-6 left-1/2 h-6 w-6 -translate-x-1/2 sm:-top-7 sm:h-7 sm:w-7"
          strokeWidth={2}
          fill="currentColor"
          fillOpacity={0.28}
          aria-hidden="true"
        />
      ) : null}

      <span
        className={`student-podium-circle ${sizeClass} ${
          entry ? "" : "student-podium-circle--empty"
        }`}
      >
        {entry ? (
          entry.avatar_url ? (
            <Image
              src={entry.avatar_url}
              alt={`Foto profil ${name}`}
              width={192}
              height={192}
              unoptimized
              className="h-full w-full object-cover"
            />
          ) : (
            <span aria-hidden="true">{entryInitial(name)}</span>
          )
        ) : (
          <UserRound
            className="h-8 w-8 sm:h-10 sm:w-10"
            strokeWidth={1.5}
            aria-hidden="true"
          />
        )}
      </span>

      <span className="student-podium-rank" aria-hidden="true">
        {entry?.rank ?? place}
      </span>
    </div>
  );
}

function PodiumSlot({
  place,
  entry,
  isCurrentUser,
}: {
  place: PodiumPlace;
  entry: LeaderboardEntry | null;
  isCurrentUser: boolean;
}) {
  const placementClass =
    place === 1
      ? "col-start-2 row-start-1"
      : place === 2
        ? "col-start-1 row-start-1 pt-4 md:pt-8"
        : "col-start-3 row-start-1 pt-4 md:pt-8";

  const label = entry
    ? `Peringkat ${entry.rank}: @${entry.username}, ${entry.total_points} poin${
        isCurrentUser ? ", kamu" : ""
      }`
    : `Peringkat ${place} belum terisi`;

  return (
    <article
      aria-label={label}
      className={`flex min-w-0 flex-col items-center text-center ${placementClass}`}
    >
      <PodiumAvatar entry={entry} place={place} isCurrentUser={isCurrentUser} />

      <div className="mt-4 flex w-full min-w-0 flex-col items-center gap-1.5 sm:mt-5 sm:gap-2">
        {entry ? (
          <>
            <div className="flex max-w-full flex-wrap items-center justify-center gap-x-1.5 gap-y-1">
              <span className="student-podium-name max-w-full truncate text-xs font-bold sm:text-sm">
                @{entry.username}
              </span>
              {isCurrentUser ? (
                <span className="student-podium-you shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold sm:text-[10px]">
                  Kamu
                </span>
              ) : null}
            </div>

            <span className="student-podium-meta max-w-full truncate text-[11px] font-medium sm:text-xs">
              Kelas {entry.class ?? "—"}
            </span>

            <span className="student-podium-points inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold sm:text-xs">
              <Trophy className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
              <span className="truncate">{entry.total_points} poin</span>
            </span>
          </>
        ) : (
          <span className="student-podium-meta text-[11px] font-medium sm:text-xs">
            Belum ada
          </span>
        )}
      </div>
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
      <main className="flex-1">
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
  const topThree = entries.slice(0, 3);
  const others = entries.slice(3);
  const currentEntry = entries.find((entry) => entry.user_id === user?.id);
  const schoolName = user?.school_name ?? "sekolahmu";

  return (
    <main className="flex-1">
      <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-4 sm:px-6 sm:pb-10 md:pt-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <h1 className="student-heading text-2xl font-bold tracking-tight sm:text-3xl">
            Leaderboard Sekolah
          </h1>

          {currentEntry ? (
            <div className="student-accent-card flex w-fit shrink-0 items-center gap-3 self-start rounded-2xl px-4 py-3 sm:self-auto">
              <span className="student-gradient-cta flex h-10 w-10 items-center justify-center rounded-xl ring-1 ring-white/15">
                <Trophy className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="student-text-accent text-[11px] font-semibold uppercase tracking-wide">
                  Peringkatmu
                </p>
                <p className="student-heading text-sm font-bold">
                  #{currentEntry.rank} · {currentEntry.total_points} poin
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <section
          aria-label="Tiga peringkat teratas"
          className="mt-4 pt-6 sm:mt-6 sm:pt-7"
        >
          <div className="grid grid-cols-3 items-start gap-2 sm:gap-5 md:gap-6">
            {PODIUM_PLACES.map((place) => {
              const entry = topThree[place - 1] ?? null;
              return (
                <PodiumSlot
                  key={place}
                  place={place}
                  entry={entry}
                  isCurrentUser={entry?.user_id === user?.id}
                />
              );
            })}
          </div>
        </section>

        <section
          aria-label="Peringkat siswa keempat dan seterusnya"
          className="student-glass student-leaderboard-table-card mt-8 overflow-hidden rounded-2xl"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left">
              <caption className="sr-only">
                Daftar siswa di posisi keempat dan seterusnya di sekolah {schoolName}
              </caption>
              <thead>
                <tr className="student-border-soft student-bg-tint-soft student-text-muted border-b text-[10px] font-semibold uppercase tracking-wider">
                  <th scope="col" className="w-28 px-4 py-3 sm:px-6">
                    Peringkat
                  </th>
                  <th scope="col" className="w-28 px-3 py-3">
                    Foto Profil
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Username
                  </th>
                  <th scope="col" className="w-24 px-3 py-3">
                    Kelas
                  </th>
                  <th scope="col" className="w-32 px-4 py-3 text-right sm:px-6">
                    Total Poin
                  </th>
                </tr>
              </thead>
              <tbody className="student-divide divide-y">
                {others.length > 0 ? (
                  others.map((entry) => {
                    const isCurrentUser = entry.user_id === user?.id;

                    return (
                      <tr
                        key={entry.user_id}
                        className={
                          isCurrentUser
                            ? "student-row-active"
                            : "student-hover-tint transition-colors duration-200"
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
                          <TableAvatar entry={entry} />
                        </td>
                        <td className="px-3 py-3.5">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <span className="student-heading break-all text-sm font-semibold">
                              @{entry.username}
                            </span>
                            {isCurrentUser ? (
                              <span className="student-badge-accent shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold">
                                Kamu
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="student-text-secondary px-3 py-3.5 text-sm font-medium">
                          {entry.class ?? "—"}
                        </td>
                        <td className="px-4 py-3.5 text-right sm:px-6">
                          <span className="student-heading text-sm font-bold">
                            {entry.total_points}
                          </span>
                          <span className="student-text-muted ml-1 text-[11px]">poin</span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={5}
                      className="student-text-muted px-4 py-10 text-center text-sm"
                    >
                      Belum ada siswa di peringkat #4 ke bawah
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section
          aria-labelledby="leaderboard-rules-title"
          className="student-glass mt-6 rounded-2xl p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <span className="student-tile-accent flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
              <Info className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="leaderboard-rules-title"
                className="student-heading text-sm font-bold tracking-tight"
              >
                Aturan Sistem Poin &amp; Tie-Breaker
              </h2>
              <ul className="student-text-secondary mt-2 list-disc space-y-1.5 pl-4 text-xs leading-5 sm:text-sm sm:leading-6">
                <li>
                  Poin tiap materi dihitung dengan rumus{" "}
                  <span className="student-badge-accent rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold sm:text-xs">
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
                  <span className="student-heading font-semibold">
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
