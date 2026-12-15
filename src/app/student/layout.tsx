"use client";

import { Suspense, useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  GraduationCap,
  Lock,
  LogOut,
  Trophy,
  User as UserIcon,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button, FullPageLoader } from "@/components/ui";

const navItems = [
  {
    href: "/student/learn",
    label: "Materi Belajar",
    icon: BookOpen,
  },
  {
    href: "/student/leaderboard",
    label: "Leaderboard Sekolah",
    icon: Trophy,
  },
  {
    href: "/student/profile",
    label: "Profil",
    icon: UserIcon,
  },
];

export default function StudentLayout({ children }: { children: ReactNode }) {
  const { status, user, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "loading") {
      return;
    }
    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    if (status === "authenticated" && user) {
      if (user.role !== "student") {
        router.replace(user.role === "admin" ? "/admin/curriculum" : "/login");
        return;
      }
      if (user.status === "pending") {
        router.replace("/pending");
        return;
      }
      if (user.status === "suspended") {
        router.replace("/suspended");
        return;
      }
      if (user.status !== "approved") {
        router.replace("/login");
      }
    }
  }, [status, user, router]);

  if (
    status !== "authenticated" ||
    !user ||
    user.role !== "student" ||
    user.status !== "approved"
  ) {
    return <FullPageLoader label="Memeriksa akses siswa..." />;
  }

  const displayName = user.full_name ?? user.username;
  const schoolName = user.school_name ?? "Sekolah belum tercatat";

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-slate-50 md:h-screen md:overflow-hidden">
      <header className="sticky top-0 z-40 shrink-0 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6">
          <div className="flex h-16 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white shadow-md shadow-indigo-600/20">
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-bold tracking-tight text-slate-900">OSN LMS</p>
                <p className="hidden text-[11px] text-slate-500 sm:block">Ruang Belajar Siswa</p>
              </div>
            </div>

            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <span
                className="hidden items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200 md:inline-flex"
                title={schoolName}
              >
                <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="max-w-[12rem] truncate">{schoolName}</span>
              </span>

              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-600">
                  {displayName.charAt(0).toUpperCase()}
                </span>
                <p className="max-w-[6rem] truncate text-xs font-semibold text-slate-800 sm:max-w-[10rem]">
                  {displayName}
                </p>
              </div>

              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 ring-1 ring-amber-200">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{user.total_points}</span>
                <span className="hidden font-semibold sm:inline">poin</span>
              </span>

              <Button
                variant="ghost"
                size="sm"
                aria-label="Keluar"
                onClick={() => {
                  logout();
                  router.replace("/login");
                }}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Keluar</span>
              </Button>
            </div>
          </div>

          <nav aria-label="Navigasi siswa" className="flex h-11 items-center gap-1 overflow-x-auto">
            <Suspense fallback={<StudentNavItems activePath={null} />}>
              <StudentNavWithPathname />
            </Suspense>
          </nav>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:overflow-hidden">{children}</div>
    </div>
  );
}

function StudentNavWithPathname() {
  const pathname = usePathname();
  return <StudentNavItems activePath={pathname} />;
}

function StudentNavItems({ activePath }: { activePath: string | null }) {
  return (
    <>
      {navItems.map((item) => {
        const active =
          activePath !== null &&
          (activePath === item.href || activePath.startsWith(`${item.href}/`));
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 sm:h-9 sm:gap-2 sm:px-3 sm:text-sm ${
              active
                ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </>
  );
}
