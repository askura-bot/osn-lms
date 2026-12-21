import type { ReactNode } from "react";
import Link from "next/link";
import { GraduationCap } from "lucide-react";

export default function AuthGlassShell({
  variant,
  children,
  width = "max-w-md",
}: {
  variant: "login" | "register";
  children: ReactNode;
  width?: string;
}) {
  return (
    <main
      className={`auth-theme auth-${variant} relative flex min-h-dvh flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-10`}
    >
      {/* Ambient glow non-interaktif, tanpa gambar & tanpa background-attachment */}
      <div aria-hidden="true" className="auth-ambient pointer-events-none fixed inset-0 -z-10 overflow-hidden" />
      <div className={`relative w-full ${width}`}>
        <div className="mb-6 flex flex-col items-center text-center">
          <Link href="/" className="auth-logo" aria-label="Beranda OSN LMS">
            <GraduationCap className="h-6 w-6" aria-hidden="true" />
          </Link>
          <p className="auth-brand-title mt-3 text-lg font-bold tracking-tight">OSN LMS</p>
          <p className="auth-brand-subtitle text-sm">
            Bimbingan Olimpiade Sains Nasional · Informatika
          </p>
        </div>
        {children}
      </div>
    </main>
  );
}
