"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  GraduationCap,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Trophy,
  User as UserIcon,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { FullPageLoader } from "@/components/ui";
import { useStudentTheme } from "@/lib/use-student-theme";
import type { StudentTheme } from "@/lib/student-theme";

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

type SidebarMode = "view" | "hide";

const SIDEBAR_MODE_STORAGE_KEY = "osn-lms:student-sidebar-mode";
const sidebarModeListeners = new Set<() => void>();
let fallbackSidebarMode: SidebarMode = "view";

function emitSidebarModeChange(): void {
  for (const listener of sidebarModeListeners) {
    listener();
  }
}

function readSidebarMode(): SidebarMode {
  if (typeof window === "undefined") {
    return "view";
  }
  try {
    const stored = window.localStorage.getItem(SIDEBAR_MODE_STORAGE_KEY);
    if (stored === "view" || stored === "hide") {
      return stored;
    }
    return fallbackSidebarMode;
  } catch {
    return fallbackSidebarMode;
  }
}

function subscribeSidebarMode(listener: () => void): () => void {
  sidebarModeListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      sidebarModeListeners.delete(listener);
    };
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === SIDEBAR_MODE_STORAGE_KEY || event.key === null) {
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    sidebarModeListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function writeSidebarMode(mode: SidebarMode): void {
  fallbackSidebarMode = mode;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(SIDEBAR_MODE_STORAGE_KEY, mode);
    } catch {
      // localStorage tidak tersedia (mode privat / kuota penuh): tetap pakai fallback memori.
    }
  }
  emitSidebarModeChange();
}

function useSidebarMode(): [SidebarMode, () => void] {
  // Snapshot server selalu "view" agar render awal klien identik dengan HTML SSR
  // (tidak ada hydration mismatch), lalu tersinkron dari localStorage setelah mount.
  const mode = useSyncExternalStore(subscribeSidebarMode, readSidebarMode, () => "view" as const);
  const toggle = useCallback(() => {
    writeSidebarMode(mode === "view" ? "hide" : "view");
  }, [mode]);
  return [mode, toggle];
}

export default function StudentShell({ children }: { children: ReactNode }) {
  const { status, user, logout } = useAuth();
  const router = useRouter();
  const [sidebarMode, toggleSidebarMode] = useSidebarMode();
  const { theme, mounted, toggleTheme } = useStudentTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const collapsed = sidebarMode === "hide";
  const resolvedTheme = mounted ? theme : null;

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

  useEffect(() => {
    if (!drawerOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [drawerOpen]);

  if (
    status !== "authenticated" ||
    !user ||
    user.role !== "student" ||
    user.status !== "approved"
  ) {
    return (
      <FullPageLoader
        label={status === "loading" ? "Memeriksa akses siswa..." : "Mengalihkan..."}
      />
    );
  }

  function handleLogout() {
    setDrawerOpen(false);
    logout();
    router.replace("/login");
  }

  return (
    <div className="flex min-h-screen flex-1 md:min-h-dvh md:overflow-x-clip">
      <aside
        id="student-sidebar"
        aria-label="Sidebar siswa"
        className={`hidden shrink-0 p-3 pr-0 transition-[width] duration-300 ease-out motion-reduce:transition-none md:sticky md:top-0 md:z-30 md:flex md:h-dvh md:self-start ${
          collapsed ? "md:w-[92px]" : "md:w-[272px]"
        }`}
      >
        <div className="student-glass student-sidebar-surface relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded-3xl">
          <div
            className="student-glow pointer-events-none absolute -top-24 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full blur-3xl"
            aria-hidden="true"
          />
          <div
            className={`relative flex shrink-0 items-center pb-3 pt-4 ${
              collapsed ? "justify-center px-2" : "px-4"
            }`}
          >
            <StudentLogo showText={!collapsed} />
          </div>

          <nav
            aria-label="Navigasi siswa"
            className={`student-sidebar-nav relative flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain ${
              collapsed ? "items-center px-2" : "px-3"
            }`}
          >
            <Suspense fallback={<SidebarNavLinks collapsed={collapsed} activePath={null} />}>
              <SidebarNavLinksWithPathname collapsed={collapsed} />
            </Suspense>
          </nav>

          <div
            className={`relative mt-auto shrink-0 pb-3 pt-3 ${
              collapsed ? "px-2" : "px-3"
            }`}
          >
            <div
              className={`student-bg-divider mb-2 h-px ${collapsed ? "mx-2" : "mx-1"}`}
              aria-hidden="true"
            />
            <div className={`flex flex-col gap-1 ${collapsed ? "items-center" : ""}`}>
              <SidebarThemeButton
                collapsed={collapsed}
                theme={resolvedTheme}
                onToggle={toggleTheme}
              />
              <SidebarToggleButton collapsed={collapsed} onToggle={toggleSidebarMode} />
              <SidebarLogoutButton collapsed={collapsed} onLogout={handleLogout} />
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="pointer-events-none sticky top-0 z-40 flex shrink-0 items-center px-3 pt-3 md:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            title="Buka menu navigasi"
            aria-label="Buka menu navigasi siswa"
            aria-controls="student-mobile-drawer"
            aria-expanded={drawerOpen}
            className="student-glass student-hover-border-accent student-hover-accent-soft student-hover-heading pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[color:var(--student-text-secondary)] backdrop-blur-md transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>

      {drawerOpen ? (
        <div
          id="student-mobile-drawer"
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi siswa"
        >
          <button
            type="button"
            aria-label="Tutup menu navigasi"
            tabIndex={-1}
            onClick={() => setDrawerOpen(false)}
            className="student-backdrop absolute inset-0 cursor-default backdrop-blur-sm"
          />
          <div className="absolute inset-y-0 left-0 flex w-[min(19rem,86vw)] p-3">
            <div className="student-glass relative flex h-full w-full flex-col overflow-hidden rounded-3xl">
              <div
                className="student-glow pointer-events-none absolute -top-24 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full blur-3xl"
                aria-hidden="true"
              />
              <div className="relative flex shrink-0 items-center justify-between gap-2 px-4 pb-3 pt-4">
                <StudentLogo showText />
                <button
                  type="button"
                  autoFocus
                  onClick={() => setDrawerOpen(false)}
                  title="Tutup menu"
                  aria-label="Tutup menu navigasi"
                  className="student-border student-bg-tint student-text-secondary student-logout-action student-danger-border-hover flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
                <nav aria-label="Navigasi siswa" className="flex flex-col gap-1 px-3">
                  <Suspense
                    fallback={
                      <SidebarNavLinks
                        collapsed={false}
                        activePath={null}
                        onNavigate={() => setDrawerOpen(false)}
                      />
                    }
                  >
                    <SidebarNavLinksWithPathname
                      collapsed={false}
                      onNavigate={() => setDrawerOpen(false)}
                    />
                  </Suspense>
                </nav>

                <div className="mt-auto px-3 pb-4 pt-3">
                  <div className="student-bg-divider mx-1 mb-2 h-px" aria-hidden="true" />
                  <div className="flex flex-col gap-1">
                    <SidebarThemeButton
                      collapsed={false}
                      theme={resolvedTheme}
                      onToggle={toggleTheme}
                    />
                    <SidebarLogoutButton collapsed={false} onLogout={handleLogout} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StudentLogo({ showText }: { showText: boolean }) {
  const logoLabel = "OSN LMS — Ruang Belajar Siswa";
  return (
    <span className={`flex min-w-0 items-center ${showText ? "gap-2.5" : "gap-0"}`}>
      <span
        className="student-gradient-cta flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-white/20"
        title={showText ? undefined : logoLabel}
        role={showText ? undefined : "img"}
        aria-label={showText ? undefined : logoLabel}
      >
        <GraduationCap className="h-5 w-5" aria-hidden="true" />
      </span>
      <span
        className={`flex min-w-0 flex-col overflow-hidden leading-tight transition-[max-width,opacity] duration-300 ease-out motion-reduce:transition-none ${
          showText ? "max-w-[10rem] opacity-100" : "max-w-0 opacity-0"
        }`}
        aria-hidden={!showText}
      >
        <span className="student-heading block truncate text-sm font-bold tracking-tight">
          OSN LMS
        </span>
        <span className="student-text-muted block truncate text-[11px]">Ruang Belajar Siswa</span>
      </span>
    </span>
  );
}

function SidebarNavLinksWithPathname({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <SidebarNavLinks
      collapsed={collapsed}
      activePath={pathname}
      onNavigate={onNavigate}
    />
  );
}

function SidebarNavLinks({
  collapsed,
  activePath,
  onNavigate,
}: {
  collapsed: boolean;
  activePath: string | null;
  onNavigate?: () => void;
}) {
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
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            aria-label={collapsed ? item.label : undefined}
            title={collapsed ? item.label : undefined}
            className={`group relative flex h-11 items-center rounded-2xl text-sm font-semibold transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
              collapsed ? "mx-auto w-11 justify-center" : "w-full gap-3 px-3.5"
            } ${
              active
                ? "student-nav-active"
                : "student-text-muted student-hover-tint student-hover-heading"
            }`}
          >
            <Icon
              className={`h-[18px] w-[18px] shrink-0 ${
                active
                  ? "text-white"
                  : "student-text-muted student-group-hover-accent transition-colors duration-200"
              }`}
              aria-hidden="true"
            />
            <span
              className={`overflow-hidden whitespace-nowrap text-left transition-[max-width,opacity] duration-200 ease-out motion-reduce:transition-none ${
                collapsed ? "max-w-0 opacity-0" : "max-w-[10rem] opacity-100"
              }`}
              aria-hidden={collapsed}
            >
              {item.label}
            </span>
          </Link>
        );
      })}
    </>
  );
}

function SidebarThemeButton({
  collapsed,
  theme,
  onToggle,
}: {
  collapsed: boolean;
  theme: StudentTheme | null;
  onToggle: () => void;
}) {
  const isLight = theme === "light";
  const label = theme === null ? "Ganti tema tampilan" : isLight ? "Mode Gelap" : "Mode Terang";
  const Icon = theme === null ? null : isLight ? Moon : Sun;
  return (
    <button
      type="button"
      onClick={onToggle}
      title={label}
      aria-label={collapsed || theme === null ? label : undefined}
      className={`student-text-muted student-hover-accent-soft student-hover-text-accent flex h-11 items-center rounded-2xl text-sm font-semibold transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
        collapsed ? "mx-auto w-11 justify-center" : "w-full gap-3 px-3.5"
      }`}
    >
      {Icon ? (
        <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      ) : (
        <span className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      )}
      <span
        className={`overflow-hidden whitespace-nowrap text-left transition-[max-width,opacity] duration-200 ease-out motion-reduce:transition-none ${
          collapsed ? "max-w-0 opacity-0" : "max-w-[10rem] opacity-100"
        }`}
        aria-hidden={collapsed}
      >
        {theme === null ? "\u00A0" : label}
      </span>
    </button>
  );
}

function SidebarToggleButton({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const label = collapsed ? "Perluas sidebar" : "Ciutkan sidebar";
  return (
    <button
      type="button"
      onClick={onToggle}
      title={label}
      aria-label={collapsed ? label : undefined}
      aria-expanded={!collapsed}
      aria-controls="student-sidebar"
      className={`student-text-muted student-hover-accent-soft student-hover-text-accent flex h-11 items-center rounded-2xl text-sm font-semibold transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
        collapsed ? "mx-auto w-11 justify-center" : "w-full gap-3 px-3.5"
      }`}
    >
      {collapsed ? (
        <PanelLeftOpen className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      ) : (
        <PanelLeftClose className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      )}
      <span
        className={`overflow-hidden whitespace-nowrap text-left transition-[max-width,opacity] duration-200 ease-out motion-reduce:transition-none ${
          collapsed ? "max-w-0 opacity-0" : "max-w-[10rem] opacity-100"
        }`}
        aria-hidden={collapsed}
      >
        {label}
      </span>
    </button>
  );
}

function SidebarLogoutButton({
  collapsed,
  onLogout,
}: {
  collapsed: boolean;
  onLogout: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onLogout}
      title={collapsed ? "Keluar" : undefined}
      aria-label={collapsed ? "Keluar" : undefined}
      className={`student-text-muted student-logout-action flex h-11 items-center rounded-2xl text-sm font-semibold transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
        collapsed ? "mx-auto w-11 justify-center" : "w-full gap-3 px-3.5"
      }`}
    >
      <LogOut className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      <span
        className={`overflow-hidden whitespace-nowrap text-left transition-[max-width,opacity] duration-200 ease-out motion-reduce:transition-none ${
          collapsed ? "max-w-0 opacity-0" : "max-w-[10rem] opacity-100"
        }`}
        aria-hidden={collapsed}
      >
        Keluar
      </span>
    </button>
  );
}
