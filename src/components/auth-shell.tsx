import type { ReactNode } from "react";
import Link from "next/link";
import { GraduationCap } from "lucide-react";

export default function AuthShell({
  children,
  width = "max-w-md",
}: {
  children: ReactNode;
  width?: string;
}) {
  return (
    <main className="relative flex min-h-full flex-1 items-center justify-center overflow-hidden bg-slate-50 px-4 py-10 sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-44 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-gradient-to-br from-indigo-200/70 via-sky-200/60 to-emerald-100/60 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-72 w-72 translate-x-1/3 translate-y-1/3 rounded-full bg-indigo-100/60 blur-3xl"
      />
      <div className={`relative w-full ${width}`}>
        <div className="mb-6 flex flex-col items-center text-center">
          <Link
            href="/"
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white shadow-lg shadow-indigo-600/25 transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            aria-label="Beranda OSN LMS"
          >
            <GraduationCap className="h-6 w-6" aria-hidden="true" />
          </Link>
          <p className="mt-3 text-lg font-bold tracking-tight text-slate-900">OSN LMS</p>
          <p className="text-sm text-slate-500">Bimbingan Olimpiade Sains Nasional · Informatika</p>
        </div>
        {children}
      </div>
    </main>
  );
}
