"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Lock, LogIn, User } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import AuthGlassShell from "@/components/auth-glass-shell";
import { Alert, Button, inputClass } from "@/components/ui";
import { getErrorMessage } from "@/lib/api";
import type { User as UserAccount } from "@/lib/types";

function destinationFor(user: UserAccount): string {
  if (user.role === "admin") {
    return "/admin/curriculum";
  }
  if (user.status === "pending") {
    return "/pending";
  }
  if (user.status === "suspended") {
    return "/suspended";
  }
  return user.is_profile_completed ? "/student/learn" : "/student/profile";
}

export default function LoginPage() {
  const { status, user, login } = useAuth();
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "authenticated" && user) {
      router.replace(destinationFor(user));
    }
  }, [status, user, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setError(null);

    const trimmedUsername = username.trim();
    if (!trimmedUsername || !password) {
      setError("Username dan password wajib diisi.");
      return;
    }

    setSubmitting(true);
    try {
      const account = await login({ username: trimmedUsername, password });
      router.replace(destinationFor(account));
    } catch (loginError) {
      setError(getErrorMessage(loginError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthGlassShell variant="login">
      <div className="auth-card rounded-2xl border p-6 sm:p-8">
        <div className="mb-6">
          <div className="auth-form-icon mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl">
            <LogIn className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="auth-title text-2xl font-bold tracking-tight">Masuk ke Akun</h1>
          <p className="auth-subtitle mt-1.5 text-sm leading-6">
            Gunakan akun yang sudah disetujui Guru/Tentor untuk melanjutkan belajar.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="username" className="auth-label mb-1.5 block text-sm font-medium">
              Username
            </label>
            <div className="relative">
              <User className="auth-input-icon" aria-hidden="true" />
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                disabled={submitting}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Masukkan username"
                className={`${inputClass} pl-10`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="auth-label mb-1.5 block text-sm font-medium">
              Password
            </label>
            <div className="relative">
              <Lock className="auth-input-icon" aria-hidden="true" />
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                disabled={submitting}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Masukkan password"
                className={`${inputClass} pl-10 pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                disabled={submitting}
                aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                className="auth-eye-btn"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error ? <Alert tone="error">{error}</Alert> : null}

          <Button type="submit" loading={submitting} className="auth-submit w-full">
            {submitting ? "Memproses..." : "Masuk"}
            {!submitting ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
          </Button>
        </form>

        <p className="auth-footer-text mt-6 text-center text-sm">
          Belum punya akun?{" "}
          <Link href="/register" className="auth-link font-semibold">
            Daftar sebagai siswa
          </Link>
        </p>
      </div>
    </AuthGlassShell>
  );
}
