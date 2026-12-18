"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Camera,
  CheckCircle2,
  Loader2,
  Lock,
  RefreshCw,
  User as UserIcon,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import {
  Alert,
  Button,
  FullPageLoader,
  cardClass,
  inputClass,
  labelClass,
} from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { GradeLevel, User } from "@/lib/types";
import { compressImage } from "@/utils/compressImage";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function StudentProfileClient() {
  const { status, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "loading") {
      return;
    }
    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    if (status === "authenticated" && user) {
      if (user.role !== "student") {
        router.replace(user.role === "admin" ? "/admin/curriculum" : "/login");
        return;
      }
      if (user.status === "pending") {
        router.replace("/pending");
        return;
      }
      if (user.status === "suspended") {
        router.replace("/suspended");
      }
    }
  }, [status, user, router]);

  if (status !== "authenticated" || !user) {
    return <FullPageLoader label="Memuat profil..." />;
  }

  if (user.role !== "student" || user.status !== "approved") {
    return <FullPageLoader label="Mengalihkan..." />;
  }

  return (
    <main className="flex-1">
      <div className="mx-auto w-full max-w-4xl px-4 pb-8 pt-4 sm:px-6 sm:pb-10 md:pt-3">
        <ProfileForm user={user} />
      </div>
    </main>
  );
}

function ProfileForm({ user }: { user: User }) {
  const { updateUser } = useAuth();
  const onboarding = !user.is_profile_completed;

  const [fullName, setFullName] = useState(user.full_name ?? "");
  const [grade, setGrade] = useState<GradeLevel | "">(
    user.class === "X" || user.class === "XI" ? user.class : "",
  );
  const [schoolId, setSchoolId] = useState(onboarding ? "" : (user.school_id ?? ""));
  const [avatarUrl, setAvatarUrl] = useState(user.avatar_url ?? "");
  const [previewUrl, setPreviewUrl] = useState<string | null>(user.avatar_url ?? null);
  const [uploading, setUploading] = useState(false);
  const [uploadInfo, setUploadInfo] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  const schoolsQuery = useQuery({
    queryKey: ["schools", "public"],
    queryFn: () => api.schools.listPublic(),
    enabled: onboarding,
    staleTime: 5 * 60_000,
  });
  const schools = schoolsQuery.data ?? [];

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    setUploadError(null);
    setUploadInfo(null);
    if (!file.type.startsWith("image/")) {
      setUploadError("File yang dipilih harus berupa gambar.");
      return;
    }

    setUploading(true);
    try {
      const compressed = await compressImage(file, "avatar");
      const uploaded = await api.upload(compressed, "avatars");

      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      const nextPreview = URL.createObjectURL(compressed);
      objectUrlRef.current = nextPreview;

      setPreviewUrl(nextPreview);
      setAvatarUrl(uploaded.url);
      setSuccessMessage(null);
      setUploadInfo(
        `Foto berhasil dikompresi (${formatFileSize(file.size)} → ${formatFileSize(compressed.size)}, WebP) dan diunggah.`,
      );
    } catch (uploadFailure) {
      setUploadError(getErrorMessage(uploadFailure));
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || uploading) {
      return;
    }
    setFormError(null);
    setSuccessMessage(null);

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setFormError("Nama lengkap wajib diisi.");
      return;
    }
    if (Array.from(trimmedName).length > 120) {
      setFormError("Nama lengkap maksimal 120 karakter.");
      return;
    }
    if (grade !== "X" && grade !== "XI") {
      setFormError("Kelas wajib dipilih (X atau XI).");
      return;
    }
    if (onboarding && !schoolId) {
      setFormError("Sekolah wajib dipilih dari daftar sekolah.");
      return;
    }
    if (!avatarUrl) {
      setFormError("Foto profil wajib diunggah terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    try {
      if (onboarding) {
        const updated = await api.student.onboarding({
          full_name: trimmedName,
          class: grade,
          school_id: schoolId,
          avatar_url: avatarUrl,
        });
        updateUser(updated);
        setSuccessMessage(
          "Profil berhasil dilengkapi. Pilihan sekolah kini terkunci permanen.",
        );
      } else {
        const updated = await api.student.updateProfile({
          full_name: trimmedName,
          class: grade,
          avatar_url: avatarUrl,
        });
        updateUser(updated);
        setSuccessMessage("Perubahan profil berhasil disimpan.");
      }
    } catch (submitError) {
      setFormError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="student-text-accent text-xs font-semibold uppercase tracking-wider">
            {onboarding ? "Onboarding" : "Pengaturan Akun"}
          </p>
          <h1 className="student-heading mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            {onboarding ? "Lengkapi Profil Siswa" : "Edit Profil"}
          </h1>
          <p className="student-text-muted mt-2 max-w-2xl text-sm leading-6">
            {onboarding
              ? "Isi data di bawah ini untuk mengaktifkan akun belajarmu. Setelah disimpan, kamu siap mengikuti bimbingan OSN Informatika."
              : "Perbarui nama lengkap, kelas, atau foto profilmu. Username, password, dan sekolah tidak dapat diubah dari halaman ini."}
          </p>
        </div>
        <span
          className={`inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
            onboarding ? "student-badge-amber" : "student-badge-emerald"
          }`}
        >
          {onboarding ? "Profil belum lengkap" : "Profil aktif"}
        </span>
      </div>

      <form onSubmit={handleSubmit} className={`${cardClass} space-y-8`} noValidate>
        <section className="space-y-4">
          <div>
            <h2 className="student-heading text-sm font-bold uppercase tracking-wide">Data Diri</h2>
            <p className="student-text-muted mt-0.5 text-xs">
              Identitas yang tampil pada leaderboard sekolahmu.
            </p>
          </div>

          <div>
            <label htmlFor="fullName" className={labelClass}>
              Nama Lengkap <span className="student-text-danger">*</span>
            </label>
            <div className="relative">
              <UserIcon
                className="student-text-muted pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="fullName"
                name="fullName"
                type="text"
                autoComplete="name"
                required
                maxLength={120}
                disabled={submitting}
                value={fullName}
                onChange={(event) => {
                  setFullName(event.target.value);
                  setSuccessMessage(null);
                }}
                placeholder="Contoh: Budi Santoso"
                className={`${inputClass} pl-10`}
              />
            </div>
          </div>

          <div className="sm:max-w-xs">
            <label htmlFor="grade" className={labelClass}>
              Kelas <span className="student-text-danger">*</span>
            </label>
            <select
              id="grade"
              name="grade"
              required
              disabled={submitting}
              value={grade}
              onChange={(event) => {
                setGrade(event.target.value as GradeLevel | "");
                setSuccessMessage(null);
              }}
              className={inputClass}
            >
              <option value="" disabled>
                Pilih kelas
              </option>
              <option value="X">X</option>
              <option value="XI">XI</option>
            </select>
            <p className="student-text-muted mt-1.5 text-xs">Pilih tingkat kelas saat ini.</p>
          </div>
        </section>

        <section className="student-border-soft space-y-4 border-t pt-8">
          <div>
            <h2 className="student-heading text-sm font-bold uppercase tracking-wide">Akun</h2>
            <p className="student-text-muted mt-0.5 text-xs">
              Informasi login terdaftar yang tidak dapat diubah sendiri.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="username" className={labelClass}>
                Username
              </label>
              <div className="relative">
                <input
                  id="username"
                  name="username"
                  type="text"
                  value={user.username}
                  disabled
                  readOnly
                  className={`${inputClass} pr-10`}
                />
                <Lock
                  className="student-text-muted pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className={labelClass}>
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type="password"
                  value="********"
                  disabled
                  readOnly
                  aria-label="Password tidak dapat diubah"
                  className={`${inputClass} pr-10`}
                />
                <Lock
                  className="student-text-muted pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>
          <p className="student-text-muted text-xs leading-5">
            Username dan password tidak dapat diubah dari halaman profil. Hubungi Guru/Tentor jika
            perlu bantuan.
          </p>
        </section>

        <section className="student-border-soft space-y-4 border-t pt-8">
          <div>
            <h2 className="student-heading text-sm font-bold uppercase tracking-wide">Sekolah</h2>
            <p className="student-text-muted mt-0.5 text-xs">
              {onboarding
                ? "Pilih sekolah dari daftar sekolah aktif yang telah dibuat Guru/Tentor."
                : "Sekolah yang tercatat pada akunmu."}
            </p>
          </div>

          {onboarding ? (
            <>
              <div>
                <label htmlFor="school" className={labelClass}>
                  Sekolah <span className="student-text-danger">*</span>
                </label>

                {schoolsQuery.isPending ? (
                  <div
                    className={`${inputClass} student-text-muted flex items-center gap-2`}
                    role="status"
                  >
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Memuat daftar sekolah...
                  </div>
                ) : schoolsQuery.isError ? (
                  <div className="space-y-2">
                    <Alert tone="error">{getErrorMessage(schoolsQuery.error)}</Alert>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        void schoolsQuery.refetch();
                      }}
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Coba lagi
                    </Button>
                  </div>
                ) : schools.length === 0 ? (
                  <Alert tone="warning">
                    Belum ada sekolah aktif. Hubungi Guru/Tentor untuk menambahkan sekolah terlebih
                    dahulu.
                  </Alert>
                ) : (
                  <select
                    id="school"
                    name="school"
                    required
                    disabled={submitting}
                    value={schoolId}
                    onChange={(event) => {
                      setSchoolId(event.target.value);
                      setSuccessMessage(null);
                    }}
                    className={inputClass}
                  >
                    <option value="" disabled>
                      Pilih sekolah
                    </option>
                    {schools.map((school) => (
                      <option key={school.id} value={school.id}>
                        {school.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <Alert tone="warning">
                <span className="font-semibold">Perhatian:</span> pilihan sekolah akan{" "}
                <span className="font-semibold">terkunci permanen</span> setelah profil disimpan
                dan tidak dapat diubah sendiri. Pastikan pilihanmu sudah benar.
              </Alert>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="school" className={labelClass}>
                  Sekolah
                </label>
                <div className="relative">
                  <input
                    id="school"
                    name="school"
                    type="text"
                    value={user.school_name ?? "Sekolah belum tercatat"}
                    disabled
                    readOnly
                    className={`${inputClass} pr-10`}
                  />
                  <Lock
                    className="student-text-muted pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                    aria-hidden="true"
                  />
                </div>
              </div>
              <p className="student-text-muted text-xs leading-5">
                Sekolah terkunci permanen. Hubungi Guru/Tentor jika perlu perbaikan data sekolah.
              </p>
            </>
          )}
        </section>

        <section className="student-border-soft space-y-4 border-t pt-8">
          <div>
            <h2 className="student-heading text-sm font-bold uppercase tracking-wide">Foto Profil</h2>
            <p className="student-text-muted mt-0.5 text-xs">
              Foto otomatis dikompresi ke WebP sebelum diunggah agar cepat dimuat.
            </p>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="student-border student-bg-tint relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border sm:h-28 sm:w-28">
              {previewUrl ? (
                <Image
                  src={previewUrl}
                  alt="Pratinjau foto profil"
                  width={112}
                  height={112}
                  unoptimized
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="student-text-muted flex h-full w-full items-center justify-center">
                  <UserIcon className="h-10 w-10" aria-hidden="true" />
                </div>
              )}
              {uploading ? (
                <span className="student-bg-upload-overlay absolute inset-0 flex items-center justify-center backdrop-blur-[1px]">
                  <Loader2
                    className="student-text-accent h-6 w-6 animate-spin"
                    aria-hidden="true"
                  />
                </span>
              ) : null}
            </div>

            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  loading={uploading}
                  disabled={submitting || uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {!uploading ? <Camera className="h-4 w-4" aria-hidden="true" /> : null}
                  {uploading ? "Mengompres & mengunggah..." : previewUrl ? "Ganti Foto" : "Pilih Foto"}
                </Button>
                <input
                  ref={fileInputRef}
                  id="avatarFile"
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={uploading || submitting}
                  onChange={(event) => {
                    void handleAvatarChange(event);
                  }}
                  aria-label="Pilih foto profil"
                />
                {previewUrl && !uploading ? (
                  <span className="student-text-emerald inline-flex items-center gap-1 text-xs font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Foto siap
                  </span>
                ) : null}
              </div>
              <p className="student-text-muted text-xs leading-5">
                Pilih gambar JPG, PNG, WebP, atau GIF. Foto akan dikompresi menjadi WebP (maks.
                150 KB, sisi terpanjang 400 px) lalu diunggah otomatis.
              </p>
              {uploadInfo ? (
                <p className="student-text-emerald flex items-start gap-1.5 text-xs font-medium leading-5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {uploadInfo}
                </p>
              ) : null}
              {uploadError ? <Alert tone="error">{uploadError}</Alert> : null}
            </div>
          </div>
        </section>

        <div className="student-border-soft space-y-4 border-t pt-8">
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          {successMessage ? <Alert tone="success">{successMessage}</Alert> : null}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="student-text-muted text-xs leading-5">
              <span className="student-text-danger">*</span> Wajib diisi. Username, password, dan
              sekolah dinonaktifkan saat edit profil.
            </p>
            <Button
              type="submit"
              loading={submitting}
              disabled={uploading}
              className="w-full sm:w-auto sm:min-w-56"
            >
              {submitting
                ? onboarding
                  ? "Menyimpan profil..."
                  : "Menyimpan perubahan..."
                : onboarding
                  ? "Simpan & Lengkapi Profil"
                  : "Simpan Perubahan"}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
