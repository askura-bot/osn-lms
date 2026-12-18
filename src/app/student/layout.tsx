import type { ReactNode } from "react";
import StudentShell from "./student-shell";

// Halaman /student/* bersifat privat (login siswa) dan datanya dinamis dari API Go.
// Guard dirender di StudentShell dan sengaja tidak merender {children} sebelum
// autentikasi selesai, sehingga validasi instant-navigation segmen ini di-skip.
export const instant = false;

// Satu aset lokal dipakai dua layer (siang & malam) agar browser hanya
// mengunduh satu file. Pergantian tema hanya mentransisikan opacity layer.
const MOUNTAIN_BG_SRC = "/images/mountain-bg.webp";

export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <div className="student-theme flex min-h-screen flex-1 flex-col">
      <div
        className="student-bg pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        aria-hidden="true"
      >
        <div className="student-bg-layer student-bg-day absolute inset-0 transition-opacity duration-500 ease-out motion-reduce:transition-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={MOUNTAIN_BG_SRC}
            alt=""
            aria-hidden="true"
            decoding="async"
            draggable={false}
            className="student-bg-img student-bg-img-day"
          />
          <div className="student-bg-scrim student-bg-scrim-day absolute inset-0" />
        </div>

        <div className="student-bg-layer student-bg-night absolute inset-0 transition-opacity duration-500 ease-out motion-reduce:transition-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={MOUNTAIN_BG_SRC}
            alt=""
            aria-hidden="true"
            decoding="async"
            draggable={false}
            className="student-bg-img student-bg-img-night"
          />
          <div className="student-bg-scrim student-bg-scrim-night absolute inset-0" />
          <div className="student-bg-stars absolute inset-0" />
        </div>

        {/* Scrim tambahan khusus route belajar (/student/learn/[lessonId]) */}
        <div className="student-bg-lesson-scrim absolute inset-0 transition-opacity duration-300 ease-out motion-reduce:transition-none" />
      </div>
      <StudentShell>{children}</StudentShell>
    </div>
  );
}
