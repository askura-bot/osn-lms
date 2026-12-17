import type { ReactNode } from "react";
import AdminShell from "./admin-shell";

// Halaman /admin/* bersifat privat (login admin) dan datanya dinamis dari API Go.
// Guard dirender di AdminShell dan sengaja tidak merender {children} sebelum
// autentikasi selesai, sehingga validasi instant-navigation segmen ini di-skip.
export const instant = false;

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
