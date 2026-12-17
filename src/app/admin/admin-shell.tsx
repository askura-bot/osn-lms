"use client";

import { Suspense, useEffect, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpenCheck, GraduationCap, LogOut, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button, FullPageLoader } from "@/components/ui";

const navItems = [
  {
    href: "/admin/curriculum",
    label: "Kurikulum & Materi",
    icon: BookOpenCheck,
  },
  {
    href: "/admin/students",
    label: "Manajemen Siswa",
    icon: Users,
  },
];

// Tinggi header admin: baris atas h-16 (4rem) + nav pb-2 dengan link h-9
// (2.75rem) + border-b 1px (0.0625rem) = 6.8125rem. Dipakai toolbar sticky
// editor agar menempel tepat di bawah header.
const adminShellStyle = { "--admin-header-offset": "6.8125rem" } as CSSProperties;

export default function AdminShell({ children }: { children: ReactNode }) {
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
    if (status === "authenticated" && user && user.role !== "admin") {
      if (user.role === "student") {
        if (user.status === "pending") {
          router.replace("/pending");
        } else if (user.status === "suspended") {
          router.replace("/suspended");
        } else {
          router.replace(user.is_profile_completed ? "/student/learn" : "/student/profile");
        }
      } else {
        router.replace("/login");
      }
    }
  }, [status, user, router]);

  if (status !== "authenticated" || !user || user.role !== "admin") {
    return <FullPageLoader label="Memeriksa akses admin..." />;
  }

  return (
    <div className="flex min-h-full flex-1 flex-col bg-slate-50" style={adminShellStyle}>
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white shadow-md shadow-indigo-600/20">
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-bold tracking-tight text-slate-900">OSN LMS</p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-700 ring-1 ring-indigo-200">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    Admin
                  </span>
                </div>
                <p className="hidden text-[11px] text-slate-500 sm:block">
                  Panel Guru/Tentor
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <div className="hidden items-center gap-2 sm:flex">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-600">
                  {user.username.charAt(0).toUpperCase()}
                </span>
                <div className="leading-tight">
                  <p className="max-w-[9rem] truncate text-xs font-semibold text-slate-800">
                    {user.username}
                  </p>
                  <p className="text-[11px] text-slate-500">Guru/Tentor</p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  logout();
                  router.replace("/login");
                }}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Keluar
              </Button>
            </div>
          </div>

          <nav aria-label="Navigasi admin" className="flex gap-1 overflow-x-auto pb-2">
            <Suspense fallback={<AdminNavItems activePath={null} />}>
              <AdminNavWithPathname />
            </Suspense>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {children}
      </main>
    </div>
  );
}

function AdminNavWithPathname() {
  const pathname = usePathname();
  return <AdminNavItems activePath={pathname} />;
}

function AdminNavItems({ activePath }: { activePath: string | null }) {
  return (
    <>
      {navItems.map((item) => {
        const active =
          activePath !== null &&
          (activePath === item.href ||
            activePath.startsWith(`${item.href}/`) ||
            (item.href === "/admin/curriculum" && activePath.startsWith("/admin/lessons/")));
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 ${
              active
                ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </>
  );
}
