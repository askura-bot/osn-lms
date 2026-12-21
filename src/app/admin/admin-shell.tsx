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
  BookOpenCheck,
  GraduationCap,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { FullPageLoader } from "@/components/ui";
import type { AdminTheme } from "@/lib/admin-theme";
import { useAdminTheme } from "@/lib/use-admin-theme";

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

type SidebarMode = "collapsed" | "expanded";

const SIDEBAR_STORAGE_KEY = "osn-lms-admin-sidebar";
const sidebarModeListeners = new Set<() => void>();
let fallbackSidebarMode: SidebarMode = "collapsed";

function emitSidebarModeChange(): void {
  for (const listener of sidebarModeListeners) {
    listener();
  }
}

function readSidebarMode(): SidebarMode {
  if (typeof window === "undefined") {
    return "collapsed";
  }
  try {
    const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (stored === "collapsed" || stored === "expanded") {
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
    if (event.key === SIDEBAR_STORAGE_KEY || event.key === null) {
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
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, mode);
    } catch {
      // localStorage tidak tersedia (mode privat / kuota penuh): tetap pakai fallback memori.
    }
  }
  emitSidebarModeChange();
}

function useAdminSidebarMode(): [SidebarMode, () => void] {
  // Snapshot server selalu "collapsed" agar render awal klien identik dengan HTML SSR
  // (tidak ada hydration mismatch), lalu tersinkron dari localStorage setelah mount.
  const mode = useSyncExternalStore(
    subscribeSidebarMode,
    readSidebarMode,
    () => "collapsed" as const,
  );
  const toggle = useCallback(() => {
    writeSidebarMode(mode === "collapsed" ? "expanded" : "collapsed");
  }, [mode]);
  return [mode, toggle];
}

function isLessonEditPath(pathname: string | null): boolean {
  return (
    pathname !== null &&
    pathname.startsWith("/admin/lessons/") &&
    pathname.endsWith("/edit")
  );
}

export default function AdminShell({ children }: { children: ReactNode }) {
  const { status, user, logout } = useAuth();
  const router = useRouter();
  const { theme, mounted, toggleTheme } = useAdminTheme();
  const [sidebarMode, toggleSidebarMode] = useAdminSidebarMode();
  const [drawerOpen, setDrawerOpen] = useState(false);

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

  if (status !== "authenticated" || !user || user.role !== "admin") {
    return (
      <div className="admin-root flex min-h-screen flex-1 flex-col">
        <FullPageLoader label="Memeriksa akses admin..." />
      </div>
    );
  }

  function handleLogout() {
    setDrawerOpen(false);
    logout();
    router.replace("/login");
  }

  return (
    <Suspense fallback={<AdminShellLoader />}>
      <AdminShellLayout
        theme={theme}
        mounted={mounted}
        onToggleTheme={toggleTheme}
        sidebarMode={sidebarMode}
        onToggleSidebar={toggleSidebarMode}
        drawerOpen={drawerOpen}
        onOpenDrawer={() => setDrawerOpen(true)}
        onCloseDrawer={() => setDrawerOpen(false)}
        onLogout={handleLogout}
      >
        {children}
      </AdminShellLayout>
    </Suspense>
  );
}

function AdminShellLoader() {
  return (
    <div className="admin-root flex min-h-screen flex-1 flex-col">
      <FullPageLoader label="Memuat panel admin..." />
    </div>
  );
}

function AdminShellLayout({
  theme,
  mounted,
  onToggleTheme,
  sidebarMode,
  onToggleSidebar,
  drawerOpen,
  onOpenDrawer,
  onCloseDrawer,
  onLogout,
  children,
}: {
  theme: AdminTheme | null;
  mounted: boolean;
  onToggleTheme: () => void;
  sidebarMode: SidebarMode;
  onToggleSidebar: () => void;
  drawerOpen: boolean;
  onOpenDrawer: () => void;
  onCloseDrawer: () => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const lessonEdit = isLessonEditPath(pathname);
  // Di halaman edit materi sidebar selalu default collapsed tanpa menimpa preferensi
  // yang tersimpan untuk halaman kurikulum/siswa; toggle manual hanya override lokal
  // yang terikat ke pathname saat ini (otomatis gugur ketika pindah halaman).
  const routeKey = pathname ?? "";
  const [editOverride, setEditOverride] = useState<{
    path: string;
    mode: SidebarMode;
  } | null>(null);
  const editOverrideMode =
    lessonEdit && editOverride && editOverride.path === routeKey ? editOverride.mode : null;
  const effectiveMode: SidebarMode = lessonEdit
    ? (editOverrideMode ?? "collapsed")
    : sidebarMode;
  const collapsed = effectiveMode === "collapsed";
  const resolvedTheme = mounted ? theme : null;

  function handleToggleSidebar() {
    if (lessonEdit) {
      setEditOverride({
        path: routeKey,
        mode: effectiveMode === "collapsed" ? "expanded" : "collapsed",
      });
      return;
    }
    onToggleSidebar();
  }

  return (
    <div className="admin-root flex min-h-screen flex-1 flex-col md:min-h-dvh md:overflow-x-clip">
      <div className="flex min-h-dvh flex-1 md:overflow-x-clip">
        <aside
          id="admin-sidebar"
          aria-label="Sidebar admin"
          className={`hidden shrink-0 md:sticky md:top-4 md:z-30 md:flex md:h-[calc(100dvh-2rem)] md:self-start md:pl-4 md:transition-[width] duration-300 ease-out motion-reduce:transition-none ${
            collapsed ? "md:w-[92px]" : "md:w-[272px]"
          }`}
        >
          <div className="admin-sidebar-surface relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded-3xl">
            <div
              className="admin-glow pointer-events-none absolute -top-24 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full"
              aria-hidden="true"
            />
            <div
              className={`relative flex shrink-0 items-center pb-3 pt-4 ${
                collapsed ? "justify-center px-2" : "px-4"
              }`}
            >
              <AdminLogo showText={!collapsed} />
            </div>

            <nav
              aria-label="Navigasi admin"
              className={`relative flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain ${
                collapsed ? "items-center px-2" : "px-3"
              }`}
            >
              <SidebarNavLinks collapsed={collapsed} activePath={pathname} />
            </nav>

            <div
              className={`relative mt-auto shrink-0 pb-3 pt-3 ${
                collapsed ? "px-2" : "px-3"
              }`}
            >
              <div
                className={`admin-divider mb-2 h-px ${collapsed ? "mx-2" : "mx-1"}`}
                aria-hidden="true"
              />
              <div className={`flex flex-col gap-1 ${collapsed ? "items-center" : ""}`}>
                <SidebarThemeButton
                  collapsed={collapsed}
                  theme={resolvedTheme}
                  onToggle={onToggleTheme}
                />
                <SidebarToggleButton collapsed={collapsed} onToggle={handleToggleSidebar} />
                <SidebarLogoutButton collapsed={collapsed} onLogout={onLogout} />
              </div>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="pointer-events-none sticky top-0 z-40 flex shrink-0 items-center px-3 pt-3 md:hidden">
            <button
              type="button"
              onClick={onOpenDrawer}
              title="Buka menu navigasi"
              aria-label="Buka menu navigasi admin"
              aria-controls="admin-mobile-drawer"
              aria-expanded={drawerOpen}
              className="admin-card admin-hover-border-accent admin-hover-accent-soft admin-hover-heading pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[color:var(--admin-text-secondary)] transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-8 pt-3 sm:px-6 md:px-8 md:py-4">
            {children}
          </main>
        </div>
      </div>

      {drawerOpen ? (
        <div
          id="admin-mobile-drawer"
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi admin"
        >
          <button
            type="button"
            aria-label="Tutup menu navigasi"
            tabIndex={-1}
            onClick={onCloseDrawer}
            className="absolute inset-0 cursor-default bg-[color:var(--admin-backdrop)]"
          />
          <div className="absolute inset-y-0 left-0 flex w-[min(19rem,86vw)] p-3">
            <div className="admin-sidebar-surface relative flex h-full w-full flex-col overflow-hidden rounded-3xl">
              <div
                className="admin-glow pointer-events-none absolute -top-24 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full"
                aria-hidden="true"
              />
              <div className="relative flex shrink-0 items-center justify-between gap-2 px-4 pb-3 pt-4">
                <AdminLogo showText />
                <button
                  type="button"
                  autoFocus
                  onClick={onCloseDrawer}
                  title="Tutup menu"
                  aria-label="Tutup menu navigasi"
                  className="admin-border admin-bg-tint admin-text-secondary admin-logout-action flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
                <nav aria-label="Navigasi admin" className="flex flex-col gap-1 px-3">
                  <SidebarNavLinks
                    collapsed={false}
                    activePath={pathname}
                    onNavigate={onCloseDrawer}
                  />
                </nav>

                <div className="mt-auto px-3 pb-4 pt-3">
                  <div className="admin-divider mx-1 mb-2 h-px" aria-hidden="true" />
                  <div className="flex flex-col gap-1">
                    <SidebarThemeButton
                      collapsed={false}
                      theme={resolvedTheme}
                      onToggle={onToggleTheme}
                    />
                    <SidebarLogoutButton collapsed={false} onLogout={onLogout} />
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

function AdminLogo({ showText }: { showText: boolean }) {
  const logoLabel = "OSN LMS — Panel Guru/Tentor";
  return (
    <span className={`flex min-w-0 items-center ${showText ? "gap-2.5" : "gap-0"}`}>
      <span
        className="admin-gradient-cta flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-white/20"
        title={showText ? undefined : logoLabel}
        role={showText ? undefined : "img"}
        aria-label={showText ? undefined : logoLabel}
      >
        <GraduationCap className="h-5 w-5" aria-hidden="true" />
      </span>
      <span
        className={`flex min-w-0 flex-col overflow-hidden leading-tight transition-[max-width,opacity] duration-300 ease-out motion-reduce:transition-none ${
          showText ? "max-w-[12rem] opacity-100" : "max-w-0 opacity-0"
        }`}
        aria-hidden={!showText}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="admin-heading block truncate text-sm font-bold tracking-tight">
            OSN LMS
          </span>
          <span className="admin-badge admin-badge-accent inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide">
            <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
            ADMIN
          </span>
        </span>
        <span className="admin-text-muted block truncate text-[11px]">Panel Guru/Tentor</span>
      </span>
    </span>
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
          (activePath === item.href ||
            activePath.startsWith(`${item.href}/`) ||
            (item.href === "/admin/curriculum" && activePath.startsWith("/admin/lessons/")));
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
                ? "admin-nav-active"
                : "admin-text-muted admin-hover-tint admin-hover-heading"
            }`}
          >
            <Icon
              className={`h-[18px] w-[18px] shrink-0 transition-colors duration-200 ${
                active
                  ? "admin-nav-icon-active"
                  : "admin-text-muted admin-group-hover-accent"
              }`}
              aria-hidden="true"
            />
            <span
              className={`overflow-hidden whitespace-nowrap text-left transition-[max-width,opacity] duration-200 ease-out motion-reduce:transition-none ${
                collapsed ? "max-w-0 opacity-0" : "max-w-[11rem] opacity-100"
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
  theme: AdminTheme | null;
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
      className={`admin-footer-action admin-footer-theme admin-text-muted admin-hover-accent-soft admin-hover-accent flex h-11 items-center rounded-2xl text-sm font-semibold transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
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
          collapsed ? "max-w-0 opacity-0" : "max-w-[11rem] opacity-100"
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
      aria-controls="admin-sidebar"
      className={`admin-footer-action admin-footer-toggle admin-text-muted admin-hover-accent-soft admin-hover-accent flex h-11 items-center rounded-2xl text-sm font-semibold transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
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
          collapsed ? "max-w-0 opacity-0" : "max-w-[11rem] opacity-100"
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
      className={`admin-footer-action admin-footer-logout admin-text-muted admin-logout-action flex h-11 items-center rounded-2xl text-sm font-semibold transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
        collapsed ? "mx-auto w-11 justify-center" : "w-full gap-3 px-3.5"
      }`}
    >
      <LogOut className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      <span
        className={`overflow-hidden whitespace-nowrap text-left transition-[max-width,opacity] duration-200 ease-out motion-reduce:transition-none ${
          collapsed ? "max-w-0 opacity-0" : "max-w-[11rem] opacity-100"
        }`}
        aria-hidden={collapsed}
      >
        Keluar
      </span>
    </button>
  );
}
