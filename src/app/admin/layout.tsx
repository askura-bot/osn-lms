import type { ReactNode } from "react";
import AdminBackground from "@/components/admin/admin-background";
import AdminShell from "./admin-shell";

// Halaman /admin/* bersifat privat (login admin) dan datanya dinamis dari API Go.
// Guard dirender di AdminShell dan sengaja tidak merender {children} sebelum
// autentikasi selesai, sehingga validasi instant-navigation segmen ini di-skip.
export const instant = false;

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="admin-theme admin-root flex min-h-screen flex-1 flex-col">
      <AdminBackground />
      <AdminShell>{children}</AdminShell>
    </div>
  );
}
