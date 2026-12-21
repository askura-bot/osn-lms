"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  ADMIN_THEME_ATTRIBUTE,
  ADMIN_THEME_STORAGE_KEY,
  type AdminTheme,
} from "@/lib/admin-theme";

type ThemeListener = () => void;

const listeners = new Set<ThemeListener>();
let mediaQuery: MediaQueryList | null = null;

function readStoredTheme(): AdminTheme | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const stored = window.localStorage.getItem(ADMIN_THEME_STORAGE_KEY);
    return stored === "dark" || stored === "light" ? stored : null;
  } catch {
    return null;
  }
}

function readDeviceTheme(): AdminTheme {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return "light";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function resolveTheme(): AdminTheme {
  return readStoredTheme() ?? readDeviceTheme();
}

function applyThemeAttribute(theme: AdminTheme): void {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute(ADMIN_THEME_ATTRIBUTE, theme);
  }
}

function notifyThemeChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

function handleMediaChange(): void {
  // Pilihan manual di localStorage selalu menang atas perubahan tema perangkat.
  if (readStoredTheme() !== null) {
    return;
  }
  applyThemeAttribute(resolveTheme());
  notifyThemeChange();
}

function handleStorage(event: StorageEvent): void {
  if (event.key !== null && event.key !== ADMIN_THEME_STORAGE_KEY) {
    return;
  }
  applyThemeAttribute(resolveTheme());
  notifyThemeChange();
}

function subscribeTheme(listener: ThemeListener): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }
  const wasEmpty = listeners.size === 0;
  listeners.add(listener);

  if (wasEmpty) {
    applyThemeAttribute(resolveTheme());
    if (typeof window.matchMedia === "function") {
      mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      mediaQuery.addEventListener("change", handleMediaChange);
    }
    window.addEventListener("storage", handleStorage);
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      mediaQuery?.removeEventListener("change", handleMediaChange);
      mediaQuery = null;
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function getServerTheme(): AdminTheme | null {
  // Server & render hidrasi tidak tahu tema perangkat/localStorage; null menandai
  // belum ter-mount agar ikon/label tidak memicu hydration mismatch.
  return null;
}

export function useAdminTheme() {
  const theme = useSyncExternalStore(subscribeTheme, resolveTheme, getServerTheme);

  const toggleTheme = useCallback(() => {
    const next: AdminTheme = resolveTheme() === "dark" ? "light" : "dark";
    try {
      window.localStorage.setItem(ADMIN_THEME_STORAGE_KEY, next);
    } catch {
      // localStorage tidak tersedia (mode privat / kuota penuh): tetap ganti tema di sesi ini.
    }
    applyThemeAttribute(next);
    notifyThemeChange();
  }, []);

  return { theme, mounted: theme !== null, toggleTheme };
}
