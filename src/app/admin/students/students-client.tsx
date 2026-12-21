"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  School,
  UserCheck,
  Users,
} from "lucide-react";
import Modal from "@/components/modal";
import { AdminNotice, type AdminNoticeData } from "@/components/admin/notice";
import { Alert, Button, inputClass, labelClass } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type {
  AdminSettableStatus,
  UpdateStudentCredentialsInput,
  User,
} from "@/lib/types";

type StudentTab = "all" | "pending" | "approved" | "suspended";

const TABS: Array<{ key: StudentTab; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "pending", label: "Menunggu Approval" },
  { key: "approved", label: "Aktif" },
  { key: "suspended", label: "Suspended" },
];

const STATUS_META: Record<string, { label: string; badge: string; dot: string }> = {
  pending: {
    label: "Menunggu Approval",
    badge: "admin-badge-amber",
    dot: "admin-dot-amber",
  },
  approved: {
    label: "Aktif",
    badge: "admin-badge-emerald",
    dot: "admin-dot-emerald",
  },
  suspended: {
    label: "Suspended",
    badge: "admin-badge-rose",
    dot: "admin-dot-rose",
  },
  rejected: {
    label: "Ditolak",
    badge: "admin-badge-neutral",
    dot: "admin-dot-neutral",
  },
};

function getStatusMeta(status: string) {
  return (
    STATUS_META[status] ?? {
      label: status,
      badge: "admin-badge-neutral",
      dot: "admin-dot-neutral",
    }
  );
}

function getDisplayName(student: User): string {
  return student.full_name?.trim() || student.username;
}

function getInitials(value: string): string {
  const parts = value.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  const initials = parts.map((part) => part.charAt(0).toUpperCase()).join("");
  return initials || "?";
}

interface QuickAction {
  key: "approve" | "suspend" | "activate";
  label: string;
  variant: "success" | "secondary";
  icon: ReactNode;
  nextStatus: AdminSettableStatus;
  successText: string;
}

function getQuickAction(student: User): QuickAction | null {
  const name = getDisplayName(student);
  if (student.status === "pending") {
    return {
      key: "approve",
      label: "Setujui",
      variant: "success",
      icon: <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />,
      nextStatus: "approved",
      successText: `${name} berhasil disetujui dan diaktifkan.`,
    };
  }
  if (student.status === "approved") {
    return {
      key: "suspend",
      label: "Suspend",
      variant: "secondary",
      icon: <Ban className="h-3.5 w-3.5" aria-hidden="true" />,
      nextStatus: "suspended",
      successText: `${name} berhasil ditangguhkan.`,
    };
  }
  if (student.status === "suspended") {
    return {
      key: "activate",
      label: "Aktifkan",
      variant: "success",
      icon: <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />,
      nextStatus: "approved",
      successText: `${name} berhasil diaktifkan kembali.`,
    };
  }
  return null;
}

export default function AdminStudentsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<StudentTab>("all");
  const [notice, setNotice] = useState<AdminNoticeData | null>(null);
  const [actionState, setActionState] = useState<string | null>(null);
  const [schoolTarget, setSchoolTarget] = useState<User | null>(null);
  const [credentialTarget, setCredentialTarget] = useState<User | null>(null);

  const studentsQuery = useQuery({
    queryKey: ["admin", "students"],
    queryFn: () => api.admin.students.list(),
  });

  const students = studentsQuery.data?.students ?? [];

  function countForTab(tab: StudentTab): number {
    if (tab === "all") {
      return students.length;
    }
    return students.filter((student) => student.status === tab).length;
  }

  const visibleStudents =
    activeTab === "all"
      ? students
      : students.filter((student) => student.status === activeTab);

  const activeTabLabel = TABS.find((tab) => tab.key === activeTab)?.label ?? "Semua";

  async function handleStatusChange(
    student: User,
    quick: QuickAction,
  ) {
    if (actionState) {
      return;
    }
    const key = `${student.id}:${quick.key}`;
    setNotice(null);
    setActionState(key);
    try {
      await api.admin.students.updateStatus(student.id, quick.nextStatus);
      await queryClient.invalidateQueries({ queryKey: ["admin", "students"] });
      setNotice({ tone: "success", text: quick.successText });
    } catch (statusError) {
      setNotice({ tone: "error", text: getErrorMessage(statusError) });
    } finally {
      setActionState(null);
    }
  }

  function handleSchoolUpdated(message: string) {
    setSchoolTarget(null);
    setNotice({ tone: "success", text: message });
  }

  function handleCredentialsUpdated(message: string) {
    setCredentialTarget(null);
    setNotice({ tone: "success", text: message });
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="admin-text-accent text-xs font-semibold uppercase tracking-wider">
          Manajemen Pengguna
        </p>
        <h1 className="admin-heading mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
          Manajemen Siswa
        </h1>
        <p className="admin-text-muted mt-2 max-w-3xl text-sm leading-6">
          Tinjau pendaftaran siswa, setujui atau tangguhkan akun, pindahkan sekolah, dan atur
          ulang kredensial login siswa.
        </p>
      </div>

      <AdminNotice notice={notice} onDismiss={() => setNotice(null)} />

      <section className="admin-card overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center gap-1 border-b border-[color:var(--admin-divider)] bg-[color:var(--admin-tint-bg-soft)] px-3 py-2">
          {TABS.map((tab) => {
            const active = tab.key === activeTab;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  active
                    ? "bg-[color:var(--admin-surface-solid)] text-[color:var(--admin-accent-text)] shadow-sm ring-1 ring-[color:var(--admin-border)]"
                    : "text-[color:var(--admin-text-secondary)] hover:bg-[color:var(--admin-surface-hover)] hover:text-[color:var(--admin-text)]"
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    active
                      ? "bg-[color:var(--admin-accent-bg)] text-[color:var(--admin-accent-text)]"
                      : "bg-[color:var(--admin-tint-bg)] text-[color:var(--admin-text-secondary)]"
                  }`}
                >
                  {studentsQuery.data ? countForTab(tab.key) : "—"}
                </span>
              </button>
            );
          })}
        </div>

        {studentsQuery.isPending ? (
          <div className="admin-text-muted flex min-h-64 flex-col items-center justify-center gap-2 text-xs">
            <Loader2
              className="h-5 w-5 animate-spin text-[color:var(--admin-accent)]"
              aria-hidden="true"
            />
            <p>Memuat data siswa...</p>
          </div>
        ) : studentsQuery.isError ? (
          <div className="space-y-3 p-4">
            <Alert tone="error">{getErrorMessage(studentsQuery.error)}</Alert>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void studentsQuery.refetch();
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Coba lagi
            </Button>
          </div>
        ) : visibleStudents.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-2 px-4 py-10 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[color:var(--admin-tint-bg)] text-[color:var(--admin-faint)] ring-1 ring-[color:var(--admin-border-soft)]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="admin-text-muted max-w-sm text-xs leading-5">
              {activeTab === "all"
                ? "Belum ada siswa yang terdaftar."
                : `Tidak ada siswa pada tab ${activeTabLabel}.`}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[64rem] border-collapse text-left">
                <caption className="sr-only">Daftar siswa terdaftar</caption>
                <thead className="border-b border-[color:var(--admin-divider)] text-[11px] font-semibold uppercase tracking-wider text-[color:var(--admin-muted)]">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      Siswa
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Kelas
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Sekolah
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[color:var(--admin-divider)]">
                  {visibleStudents.map((student) => {
                    const displayName = getDisplayName(student);
                    const statusMeta = getStatusMeta(student.status);
                    const quick = getQuickAction(student);
                    const quickKey = quick ? `${student.id}:${quick.key}` : null;
                    return (
                      <tr
                        key={student.id}
                        className="transition-colors hover:bg-[color:var(--admin-row-hover-bg)]"
                      >
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[color:var(--admin-accent-bg)] text-xs font-bold text-[color:var(--admin-accent-text)] ring-1 ring-[color:var(--admin-border-soft)]">
                              {student.avatar_url ? (
                                <Image
                                  src={student.avatar_url}
                                  alt={`Foto profil ${displayName}`}
                                  width={40}
                                  height={40}
                                  unoptimized
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                getInitials(displayName)
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="admin-heading truncate text-sm font-semibold">
                                {displayName}
                              </p>
                              {student.full_name ? (
                                <p className="admin-text-muted truncate text-xs">
                                  @{student.username}
                                </p>
                              ) : null}
                              {!student.is_profile_completed ? (
                                <p className="admin-text-amber mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold">
                                  <span
                                    className="admin-dot-amber h-1.5 w-1.5 rounded-full"
                                    aria-hidden="true"
                                  />
                                  Profil belum lengkap
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="admin-text-secondary whitespace-nowrap px-4 py-3.5 text-sm">
                          {student.class ? `Kelas ${student.class}` : "—"}
                        </td>
                        <td className="admin-text-secondary px-4 py-3.5 text-sm">
                          <span className="block max-w-[13rem] break-words">
                            {student.school_name ?? "—"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`admin-badge inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badge}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`}
                              aria-hidden="true"
                            />
                            {statusMeta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {quick ? (
                              <Button
                                variant={quick.variant}
                                size="sm"
                                loading={actionState === quickKey}
                                disabled={actionState !== null}
                                onClick={() => {
                                  void handleStatusChange(student, quick);
                                }}
                              >
                                {actionState === quickKey ? null : quick.icon}
                                {quick.label}
                              </Button>
                            ) : null}
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setNotice(null);
                                setSchoolTarget(student);
                              }}
                            >
                              <School className="h-3.5 w-3.5" aria-hidden="true" />
                              Ganti Sekolah
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setNotice(null);
                                setCredentialTarget(student);
                              }}
                            >
                              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                              Reset Akun
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="admin-text-muted flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--admin-divider)] bg-[color:var(--admin-tint-bg-soft)] px-4 py-3 text-xs">
              <span>
                Menampilkan {visibleStudents.length} dari {students.length} siswa
              </span>
              <span>Tab aktif: {activeTabLabel}</span>
            </div>
          </>
        )}
      </section>

      {schoolTarget ? (
        <ChangeSchoolModal
          student={schoolTarget}
          onClose={() => setSchoolTarget(null)}
          onUpdated={handleSchoolUpdated}
        />
      ) : null}

      {credentialTarget ? (
        <ResetCredentialsModal
          student={credentialTarget}
          onClose={() => setCredentialTarget(null)}
          onUpdated={handleCredentialsUpdated}
        />
      ) : null}
    </div>
  );
}

function ChangeSchoolModal({
  student,
  onClose,
  onUpdated,
}: {
  student: User;
  onClose: () => void;
  onUpdated: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [selectedSchoolId, setSelectedSchoolId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const schoolsQuery = useQuery({
    queryKey: ["admin", "schools"],
    queryFn: () => api.admin.listSchools(),
  });

  const allSchools = schoolsQuery.data ?? [];
  const activeSchools = allSchools.filter((school) => school.is_active);
  const currentSchool = allSchools.find((school) => school.id === student.school_id);
  const currentSchoolName = currentSchool?.name ?? student.school_name ?? "Belum ada sekolah";
  const displayName = getDisplayName(student);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setError(null);
    if (!selectedSchoolId) {
      setError("Pilih sekolah baru terlebih dahulu.");
      return;
    }
    if (selectedSchoolId === student.school_id) {
      setError("Sekolah baru harus berbeda dari sekolah saat ini.");
      return;
    }
    setSubmitting(true);
    try {
      await api.admin.students.updateSchool(student.id, { school_id: selectedSchoolId });
      await queryClient.invalidateQueries({ queryKey: ["admin", "students"] });
      onUpdated(`Sekolah ${displayName} berhasil diperbarui.`);
    } catch (schoolError) {
      setError(getErrorMessage(schoolError));
    } finally {
      setSubmitting(false);
    }
  }

  const formId = "change-school-form";

  return (
    <Modal
      open
      onClose={onClose}
      title="Ganti Sekolah"
      description={`Perbarui sekolah untuk ${displayName}.`}
      busy={submitting}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={submitting}
            disabled={
              schoolsQuery.isPending || schoolsQuery.isError || activeSchools.length === 0
            }
          >
            Simpan Sekolah
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="admin-surface-soft rounded-xl px-3.5 py-3 text-sm">
          <p className="admin-text-muted text-xs font-medium">Sekolah saat ini</p>
          <p className="admin-heading mt-0.5 font-semibold">{currentSchoolName}</p>
        </div>

        {error ? <Alert tone="error">{error}</Alert> : null}

        {schoolsQuery.isPending ? (
          <div className="admin-text-muted flex items-center gap-2 text-xs">
            <Loader2
              className="h-4 w-4 animate-spin text-[color:var(--admin-accent)]"
              aria-hidden="true"
            />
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
        ) : activeSchools.length === 0 ? (
          <Alert tone="warning">
            Belum ada sekolah aktif. Aktifkan atau tambahkan sekolah terlebih dahulu melalui menu
            Kurikulum &amp; Materi.
          </Alert>
        ) : (
          <div>
            <label htmlFor="change-school-select" className={labelClass}>
              Sekolah Baru
            </label>
            <select
              id="change-school-select"
              value={selectedSchoolId}
              onChange={(event) => setSelectedSchoolId(event.target.value)}
              disabled={submitting}
              className={inputClass}
            >
              <option value="">Pilih sekolah aktif...</option>
              {activeSchools.map((school) => (
                <option key={school.id} value={school.id}>
                  {school.name}
                </option>
              ))}
            </select>
            <p className="admin-text-muted mt-1.5 text-xs">
              Hanya sekolah berstatus aktif yang dapat dipilih.
            </p>
          </div>
        )}
      </form>
    </Modal>
  );
}

function ResetCredentialsModal({
  student,
  onClose,
  onUpdated,
}: {
  student: User;
  onClose: () => void;
  onUpdated: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState(student.username);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const displayName = getDisplayName(student);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setError(null);
    const trimmedUsername = username.trim();
    const usernameChanged = trimmedUsername !== student.username;
    const passwordProvided = password.length > 0;

    if (usernameChanged && !/^[A-Za-z0-9_.-]{3,50}$/.test(trimmedUsername)) {
      setError(
        "Username harus 3–50 karakter dan hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung.",
      );
      return;
    }
    if (!usernameChanged && !passwordProvided) {
      setError("Ubah username atau isi password baru terlebih dahulu.");
      return;
    }
    if (passwordProvided) {
      const passwordBytes = new TextEncoder().encode(password).length;
      if (passwordBytes < 8 || passwordBytes > 72) {
        setError("Password baru harus 8–72 byte.");
        return;
      }
    }

    const payload: UpdateStudentCredentialsInput = {};
    if (usernameChanged) {
      payload.username = trimmedUsername;
    }
    if (passwordProvided) {
      payload.password = password;
    }

    setSubmitting(true);
    try {
      await api.admin.students.updateCredentials(student.id, payload);
      await queryClient.invalidateQueries({ queryKey: ["admin", "students"] });
      onUpdated(`Kredensial ${displayName} berhasil diperbarui.`);
    } catch (credentialError) {
      setError(getErrorMessage(credentialError));
    } finally {
      setSubmitting(false);
    }
  }

  const formId = "reset-credentials-form";

  return (
    <Modal
      open
      onClose={onClose}
      title="Reset Kredensial Akun"
      description={`Perbarui username atau password untuk ${displayName}.`}
      busy={submitting}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button type="submit" form={formId} loading={submitting}>
            Simpan Kredensial
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error ? <Alert tone="error">{error}</Alert> : null}

        <div>
          <label htmlFor="reset-username" className={labelClass}>
            Username
          </label>
          <input
            id="reset-username"
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            disabled={submitting}
            autoComplete="off"
            spellCheck={false}
            className={inputClass}
          />
          <p className="admin-text-muted mt-1.5 text-xs">
            3–50 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.
          </p>
        </div>

        <div>
          <label htmlFor="reset-password" className={labelClass}>
            Password Baru <span className="admin-text-faint font-normal">(opsional)</span>
          </label>
          <div className="relative">
            <input
              id="reset-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={submitting}
              autoComplete="new-password"
              className={`${inputClass} pr-11`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              disabled={submitting}
              aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
              className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[color:var(--admin-faint)] transition-colors hover:bg-[color:var(--admin-surface-hover)] hover:text-[color:var(--admin-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="admin-text-muted mt-1.5 text-xs">
            Biarkan kosong jika tidak ingin mengganti password. Minimal 8 karakter, maksimal 72
            byte.
          </p>
        </div>

        <p className="admin-text-muted text-xs leading-5">
          Perubahan langsung berlaku. Siswa perlu menggunakan kredensial baru pada login
          berikutnya.
        </p>
      </form>
    </Modal>
  );
}
