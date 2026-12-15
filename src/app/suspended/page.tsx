import Link from "next/link";
import { Ban, LogIn } from "lucide-react";
import AuthShell from "@/components/auth-shell";
import { buttonClass, cardClass } from "@/components/ui";

export default function SuspendedPage() {
  return (
    <AuthShell width="max-w-lg">
      <div className={cardClass}>
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200">
          <Ban className="h-6 w-6" aria-hidden="true" />
        </div>
        <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200">
          Status: Dinonaktifkan
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
          Akunmu Sedang Dinonaktifkan
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Akses akunmu sedang dinonaktifkan (Alumni/Nonaktif). Selama dinonaktifkan, kamu tidak
          dapat masuk atau mengakses materi pembelajaran.
        </p>
        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm leading-6 text-slate-600">
          Hubungi Guru/Tentor untuk informasi lebih lanjut atau jika akunmu perlu diaktifkan
          kembali.
        </div>

        <Link href="/login" className={buttonClass("primary", "md", "mt-7 w-full")}>
          <LogIn className="h-4 w-4" aria-hidden="true" />
          Kembali ke Halaman Login
        </Link>
      </div>
    </AuthShell>
  );
}
