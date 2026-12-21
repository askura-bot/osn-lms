"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Lock, User, UserPlus } from "lucide-react";
import AuthGlassShell from "@/components/auth-glass-shell";
import { Alert, Button, inputClass } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";

const USERNAME_PATTERN = /^[A-Za-z0-9_.-]{3,50}$/;

function validateForm(username: string, password: string, confirmPassword: string): string | null {
  if (!USERNAME_PATTERN.test(username)) {
    return "Username harus 3-50 karakter dan hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung.";
  }
  if (password.length < 8) {
    return "Password minimal 8 karakter.";
  }
  if (new TextEncoder().encode(password).length > 72) {
    return "Password maksimal 72 karakter.";
  }
  if (password !== confirmPassword) {
    return "Konfirmasi password tidak cocok.";
  }
  return null;
}

export default function RegisterPage() {
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setError(null);

    const trimmedUsername = username.trim();
    const validationError = validateForm(trimmedUsername, password, confirmPassword);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      await api.auth.register({ username: trimmedUsername, password });
      router.replace("/pending");
    } catch (registerError) {
      setError(getErrorMessage(registerError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthGlassShell variant="register">
      <div className="auth-card rounded-2xl border p-6 sm:p-8">
        <div className="mb-6">
          <div className="auth-form-icon mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="auth-title text-2xl font-bold tracking-tight">Daftar Akun Siswa</h1>
          <p className="auth-subtitle mt-1.5 text-sm leading-6">
            Buat akun dengan username dan password. Akun perlu disetujui Guru/Tentor sebelum dapat
            digunakan untuk masuk.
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
                placeholder="Contoh: budi_40"
                className={`${inputClass} pl-10`}
              />
            </div>
            <p className="auth-hint mt-1.5 text-xs">
              3-50 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.
            </p>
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
                autoComplete="new-password"
                required
                disabled={submitting}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Minimal 8 karakter"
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

          <div>
            <label
              htmlFor="confirmPassword"
              className="auth-label mb-1.5 block text-sm font-medium"
            >
              Konfirmasi Password
            </label>
            <div className="relative">
              <Lock className="auth-input-icon" aria-hidden="true" />
              <input
                id="confirmPassword"
                name="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                disabled={submitting}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Ulangi password"
                className={`${inputClass} pl-10 pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((visible) => !visible)}
                disabled={submitting}
                aria-label={
                  showConfirmPassword ? "Sembunyikan konfirmasi password" : "Tampilkan konfirmasi password"
                }
                className="auth-eye-btn"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error ? <Alert tone="error">{error}</Alert> : null}

          <Button type="submit" loading={submitting} className="auth-submit w-full">
            {submitting ? "Mendaftar..." : "Daftar"}
            {!submitting ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
          </Button>
        </form>

        <p className="auth-footer-text mt-6 text-center text-sm">
          Sudah punya akun?{" "}
          <Link href="/login" className="auth-link font-semibold">
            Masuk di sini
          </Link>
        </p>
      </div>
    </AuthGlassShell>
  );
}
