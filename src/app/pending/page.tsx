import Link from "next/link";
import { Clock, LogIn } from "lucide-react";
import AuthShell from "@/components/auth-shell";
import { buttonClass, cardClass } from "@/components/ui";

const steps = [
  {
    title: "Pendaftaran diterima",
    description: "Akunmu sudah tersimpan dengan status menunggu persetujuan.",
  },
  {
    title: "Peninjauan Guru/Tentor",
    description: "Guru/Tentor akan memeriksa dan menyetujui akun sebelum kamu dapat masuk.",
  },
  {
    title: "Lengkapi profil",
    description:
      "Setelah disetujui, masuk lalu isi nama lengkap, kelas, foto profil, dan sekolah untuk mulai belajar.",
  },
];

export default function PendingPage() {
  return (
    <AuthShell width="max-w-lg">
      <div className={cardClass}>
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200">
          <Clock className="h-6 w-6" aria-hidden="true" />
        </div>
        <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
          Status: Menunggu Persetujuan
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
          Akunmu Sedang Menunggu Persetujuan
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Terima kasih sudah mendaftar di OSN LMS. Akunmu belum dapat digunakan sampai disetujui
          oleh Guru/Tentor.
        </p>

        <ol className="mt-6 space-y-4">
          {steps.map((step, index) => (
            <li key={step.title} className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-600">
                {index + 1}
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-800">{step.title}</p>
                <p className="mt-0.5 text-sm leading-5 text-slate-500">{step.description}</p>
              </div>
            </li>
          ))}
        </ol>

        <Link href="/login" className={buttonClass("primary", "md", "mt-7 w-full")}>
          <LogIn className="h-4 w-4" aria-hidden="true" />
          Ke Halaman Login
        </Link>
        <p className="mt-4 text-center text-xs leading-5 text-slate-500">
          Jika akunmu ditolak atau butuh bantuan, hubungi Guru/Tentor.
        </p>
      </div>
    </AuthShell>
  );
}
