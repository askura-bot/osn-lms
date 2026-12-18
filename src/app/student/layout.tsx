import type { ReactNode } from "react";
import StudentShell from "./student-shell";

// Halaman /student/* bersifat privat (login siswa) dan datanya dinamis dari API Go.
// Guard dirender di StudentShell dan sengaja tidak merender {children} sebelum
// autentikasi selesai, sehingga validasi instant-navigation segmen ini di-skip.
export const instant = false;

export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <div className="student-theme flex min-h-screen flex-1 flex-col">
      <StudentShell>{children}</StudentShell>
    </div>
  );
}
