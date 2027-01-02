"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CopyPlus, Loader2, RefreshCw, Trash2 } from "lucide-react";
import Modal from "@/components/modal";
import { Alert, Button, inputClass, labelClass, textareaClass } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type {
  AdminSchool,
  Category,
  DuplicateResult,
  DuplicateSourceType,
  LessonStatus,
  LessonSummary,
  Subcategory,
} from "@/lib/types";

export type FolderModalTarget =
  | { kind: "school"; mode: "create" }
  | { kind: "school"; mode: "edit"; school: AdminSchool }
  | { kind: "category"; mode: "create"; schoolId: string; contextLabel: string }
  | { kind: "category"; mode: "edit"; category: Category; contextLabel: string }
  | { kind: "subcategory"; mode: "create"; categoryId: string; contextLabel: string }
  | { kind: "subcategory"; mode: "edit"; subcategory: Subcategory; contextLabel: string };

export function FolderFormModal({
  target,
  onClose,
  onSuccess,
}: {
  target: FolderModalTarget;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const editing = target.mode === "edit";
  const entityLabel =
    target.kind === "school"
      ? "Sekolah"
      : target.kind === "category"
        ? "Bidang Utama"
        : "Sub-Bidang";
  const titleLabel =
    target.kind === "school"
      ? "Nama Sekolah"
      : target.kind === "category"
        ? "Nama Bidang Utama"
        : "Nama Sub-Bidang";

  const [title, setTitle] = useState(() => {
    if (target.kind === "school") {
      return target.mode === "edit" ? target.school.name : "";
    }
    if (target.kind === "category") {
      return target.mode === "edit" ? target.category.title : "";
    }
    return target.mode === "edit" ? target.subcategory.title : "";
  });
  const [description, setDescription] = useState(() =>
    target.kind === "school" && target.mode === "edit" ? (target.school.description ?? "") : "",
  );
  const [isActive, setIsActive] = useState(() =>
    target.kind === "school" && target.mode === "edit" ? target.school.is_active : true,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const descriptionText =
    target.kind === "school"
      ? editing
        ? "Perbarui informasi sekolah pada daftar kurikulum."
        : "Tambahkan sekolah baru ke daftar kurikulum."
      : target.kind === "category"
        ? `Sekolah: ${target.contextLabel}`
        : `Bidang: ${target.contextLabel}`;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setError(null);

    const trimmed = title.trim();
    if (!trimmed) {
      setError(`${titleLabel} wajib diisi.`);
      return;
    }
    if (Array.from(trimmed).length > 150) {
      setError(`${titleLabel} maksimal 150 karakter.`);
      return;
    }

    setSubmitting(true);
    try {
      if (target.kind === "school") {
        const payload = {
          name: trimmed,
          description: description.trim() ? description.trim() : null,
          is_active: isActive,
        };
        if (target.mode === "create") {
          await api.admin.createSchool(payload);
        } else {
          await api.admin.updateSchool(target.school.id, payload);
        }
      } else if (target.kind === "category") {
        if (target.mode === "create") {
          await api.admin.createCategory({ school_id: target.schoolId, title: trimmed });
        } else {
          await api.admin.updateCategory(target.category.id, {
            school_id: target.category.school_id,
            title: trimmed,
          });
        }
      } else if (target.mode === "create") {
        await api.admin.createSubcategory({ category_id: target.categoryId, title: trimmed });
      } else {
        await api.admin.updateSubcategory(target.subcategory.id, {
          category_id: target.subcategory.category_id,
          title: trimmed,
        });
      }
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      onSuccess(`${entityLabel} berhasil ${editing ? "diperbarui" : "ditambahkan"}.`);
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      busy={submitting}
      title={`${editing ? "Edit" : "Tambah"} ${entityLabel}`}
      description={descriptionText}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button type="submit" form="folder-form" loading={submitting}>
            {editing ? "Simpan Perubahan" : "Tambah"}
          </Button>
        </>
      }
    >
      <form id="folder-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="folder-title" className={labelClass}>
            {titleLabel} <span className="text-[color:var(--admin-danger)]">*</span>
          </label>
          <input
            id="folder-title"
            name="title"
            type="text"
            autoFocus
            required
            maxLength={150}
            disabled={submitting}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={`Masukkan ${titleLabel.toLowerCase()}`}
            className={inputClass}
          />
        </div>

        {target.kind === "school" ? (
          <>
            <div>
              <label htmlFor="folder-description" className={labelClass}>
                Deskripsi <span className="admin-text-faint font-normal">(opsional)</span>
              </label>
              <textarea
                id="folder-description"
                name="description"
                disabled={submitting}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Deskripsi singkat sekolah atau catatan internal"
                className={textareaClass}
              />
            </div>

            <label className="admin-surface-soft flex cursor-pointer items-start gap-3 rounded-xl p-3.5">
              <input
                type="checkbox"
                checked={isActive}
                disabled={submitting}
                onChange={(event) => setIsActive(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[color:var(--admin-border-strong)] accent-[color:var(--admin-accent)]"
              />
              <span>
                <span className="admin-heading block text-sm font-medium">Sekolah aktif</span>
                <span className="admin-text-muted mt-0.5 block text-xs leading-5">
                  Sekolah aktif muncul di pilihan onboarding siswa dan dapat dipilih sebagai sekolah
                  asal siswa.
                </span>
              </span>
            </label>
          </>
        ) : null}

        {error ? <Alert tone="error">{error}</Alert> : null}
      </form>
    </Modal>
  );
}

export type DeleteTarget =
  | { kind: "school"; id: string; title: string }
  | { kind: "category"; id: string; title: string }
  | { kind: "subcategory"; id: string; title: string }
  | { kind: "lesson"; id: string; subcategoryId: string; title: string };

const deleteConfig: Record<DeleteTarget["kind"], { entity: string; cascade: string }> = {
  school: {
    entity: "Sekolah",
    cascade:
      "Menghapus sekolah akan menghapus permanen seluruh bidang utama, sub-bidang, materi, petunjuk, dan progres siswa di dalamnya.",
  },
  category: {
    entity: "Bidang Utama",
    cascade:
      "Menghapus bidang utama akan menghapus permanen seluruh sub-bidang, materi, petunjuk, dan progres siswa di dalamnya.",
  },
  subcategory: {
    entity: "Sub-Bidang",
    cascade:
      "Menghapus sub-bidang akan menghapus permanen seluruh materi, petunjuk, dan progres siswa di dalamnya.",
  },
  lesson: {
    entity: "Materi",
    cascade:
      "Menghapus materi akan menghapus permanen konten, petunjuk, dan progres siswa pada materi tersebut.",
  },
};

export function DeleteConfirmModal({
  target,
  onClose,
  onDeleted,
}: {
  target: DeleteTarget;
  onClose: () => void;
  onDeleted: (target: DeleteTarget, message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const config = deleteConfig[target.kind];

  async function handleDelete() {
    if (submitting) {
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      if (target.kind === "school") {
        await api.admin.deleteSchool(target.id);
      } else if (target.kind === "category") {
        await api.admin.deleteCategory(target.id);
      } else if (target.kind === "subcategory") {
        await api.admin.deleteSubcategory(target.id);
      } else {
        await api.admin.deleteLesson(target.id);
      }
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      onDeleted(target, `${config.entity} "${target.title}" berhasil dihapus.`);
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      busy={submitting}
      size="md"
      title={`Hapus ${config.entity}?`}
      description="Tindakan ini tidak dapat dibatalkan."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button variant="danger" loading={submitting} onClick={() => void handleDelete()}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Hapus Permanen
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="admin-surface-soft rounded-xl px-4 py-3">
          <p className="admin-text-muted text-xs font-semibold uppercase tracking-wide">
            {config.entity}
          </p>
          <p className="admin-heading mt-0.5 break-words text-sm font-semibold">{target.title}</p>
        </div>
        <Alert tone="warning">{config.cascade}</Alert>
        {error ? <Alert tone="error">{error}</Alert> : null}
      </div>
    </Modal>
  );
}

export type LessonModalTarget =
  | { mode: "create"; subcategoryId: string; contextLabel: string }
  | { mode: "edit"; lesson: LessonSummary; contextLabel: string };

type LessonSaveAction = "save" | "add-another" | "edit-content";

export function LessonFormModal({
  target,
  onClose,
  onSuccess,
  onEditCreated,
}: {
  target: LessonModalTarget;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onEditCreated: (lessonId: string) => void;
}) {
  const queryClient = useQueryClient();
  const editing = target.mode === "edit";
  const [title, setTitle] = useState(() => (target.mode === "edit" ? target.lesson.title : ""));
  const [status, setStatus] = useState<LessonStatus>(() =>
    target.mode === "edit" && target.lesson.status === "published" ? "published" : "draft",
  );
  const [pendingAction, setPendingAction] = useState<LessonSaveAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const actionInFlightRef = useRef(false);
  const focusTitleAfterResetRef = useRef(false);
  const busy = pendingAction !== null;

  useEffect(() => {
    if (!focusTitleAfterResetRef.current || busy) {
      return;
    }
    focusTitleAfterResetRef.current = false;
    titleInputRef.current?.focus();
  }, [busy]);

  async function runAction(action: LessonSaveAction) {
    if (actionInFlightRef.current) {
      return;
    }
    setError(null);
    setSuccess(null);

    const trimmed = title.trim();
    if (!trimmed) {
      setError("Judul materi wajib diisi.");
      return;
    }
    if (Array.from(trimmed).length > 200) {
      setError("Judul materi maksimal 200 karakter.");
      return;
    }

    actionInFlightRef.current = true;
    setPendingAction(action);
    try {
      if (target.mode === "edit") {
        await api.admin.updateLesson(target.lesson.id, { title: trimmed, status });
        await queryClient.invalidateQueries({ queryKey: ["admin"] });
        onSuccess("Materi berhasil diperbarui.");
        return;
      }

      const created = await api.admin.createLesson({
        subcategory_id: target.subcategoryId,
        title: trimmed,
        status: "draft",
      });
      const summary: LessonSummary = {
        id: created.id,
        subcategory_id: created.subcategory_id,
        title: created.title,
        status: created.status,
        order_index: created.order_index,
        hint_count: created.hints?.length ?? 0,
        updated_at: created.updated_at,
      };
      queryClient.setQueryData<LessonSummary[]>(
        ["admin", "lessons", target.subcategoryId],
        (current) => {
          const withoutDuplicate = (current ?? []).filter(
            (lesson) => lesson.id !== summary.id,
          );
          return [...withoutDuplicate, summary].sort((a, b) => a.order_index - b.order_index);
        },
      );
      void queryClient.invalidateQueries({
        queryKey: ["admin", "lessons", target.subcategoryId],
      });

      const message = `Materi "${created.title}" berhasil ditambahkan sebagai Draft.`;
      if (action === "save") {
        onSuccess(message);
        return;
      }
      if (action === "add-another") {
        setTitle("");
        setError(null);
        setSuccess(message);
        focusTitleAfterResetRef.current = true;
        return;
      }
      onEditCreated(created.id);
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      actionInFlightRef.current = false;
      setPendingAction(null);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runAction("save");
  }

  const createActionButtonClass =
    "grow basis-full min-[360px]:basis-[calc(50%-0.25rem)] sm:grow-0 sm:basis-auto";

  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      title={editing ? "Edit Materi" : "Tambah Materi"}
      description={`Sub-bidang: ${target.contextLabel}`}
      footer={
        editing ? (
          <>
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Batal
            </Button>
            <Button
              type="submit"
              form="lesson-form"
              loading={pendingAction === "save"}
              disabled={busy}
            >
              Simpan Perubahan
            </Button>
          </>
        ) : (
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <Button
              variant="secondary"
              onClick={onClose}
              disabled={busy}
              className={createActionButtonClass}
            >
              Batal
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                void runAction("add-another");
              }}
              loading={pendingAction === "add-another"}
              disabled={busy}
              className={createActionButtonClass}
            >
              Tambah Lagi
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                void runAction("edit-content");
              }}
              loading={pendingAction === "edit-content"}
              disabled={busy}
              className={`admin-lesson-edit-action ${createActionButtonClass}`}
            >
              Edit Isi
            </Button>
            <Button
              type="submit"
              form="lesson-form"
              loading={pendingAction === "save"}
              disabled={busy}
              className={createActionButtonClass}
            >
              Simpan
            </Button>
          </div>
        )
      }
    >
      <form id="lesson-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="lesson-title" className={labelClass}>
            Judul Materi <span className="text-[color:var(--admin-danger)]">*</span>
          </label>
          <input
            ref={titleInputRef}
            id="lesson-title"
            name="title"
            type="text"
            autoFocus
            required
            maxLength={200}
            disabled={busy}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Contoh: Pengenalan Algoritma dan Kompleksitas"
            className={inputClass}
          />
        </div>

        {editing ? (
          <div>
            <label htmlFor="lesson-status" className={labelClass}>
              Status Materi
            </label>
            <select
              id="lesson-status"
              name="status"
              disabled={busy}
              value={status}
              onChange={(event) => setStatus(event.target.value as LessonStatus)}
              className={inputClass}
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
            <p className="admin-text-muted mt-1.5 text-xs leading-5">
              Status Published hanya dapat dipilih jika materi sudah memiliki soal dan kunci
              jawaban.
            </p>
          </div>
        ) : (
          <Alert tone="info">
            Materi baru akan dibuat dengan status Draft. Kamu dapat mengubah judul dan status
            setelah materi tersimpan.
          </Alert>
        )}

        {success ? <Alert tone="success">{success}</Alert> : null}
        {error ? <Alert tone="error">{error}</Alert> : null}
      </form>
    </Modal>
  );
}

export type DuplicateTarget = {
  sourceType: DuplicateSourceType;
  sourceId: string;
  title: string;
};

const sourceLabels: Record<DuplicateSourceType, string> = {
  category: "Bidang Utama",
  subcategory: "Sub-Bidang",
  lesson: "Materi",
};

const copyDescriptions: Record<DuplicateSourceType, string> = {
  category:
    "Seluruh isi bidang utama ini (semua sub-bidang, materi, petunjuk, dan konten materi) akan disalin sebagai bidang baru di sekolah tujuan. Konten sumber tidak berubah.",
  subcategory:
    "Seluruh isi sub-bidang ini (semua materi dan petunjuknya) akan disalin sebagai sub-bidang baru di bidang tujuan. Konten sumber tidak berubah.",
  lesson:
    "Materi ini akan disalin sebagai materi baru di sub-bidang tujuan, termasuk konten, kunci jawaban, pembahasan, dan seluruh petunjuknya. Konten sumber tidak berubah.",
};

function describeDuplicateResult(result: DuplicateResult): string {
  const { categories, subcategories, lessons, hints } = result.copied;
  const parts: string[] = [];
  if (categories > 0) {
    parts.push(`${categories} bidang utama`);
  }
  if (subcategories > 0) {
    parts.push(`${subcategories} sub-bidang`);
  }
  if (lessons > 0) {
    parts.push(`${lessons} materi`);
  }
  parts.push(`${hints} petunjuk`);
  return `Duplikasi berhasil: ${parts.join(", ")} disalin ke folder tujuan.`;
}

interface DestinationOption {
  value: string;
  label: string;
}

function DestinationField({
  id,
  label,
  value,
  onChange,
  placeholder,
  options,
  loading = false,
  error = null,
  onRetry,
  disabled = false,
  emptyText = "Belum ada pilihan tujuan.",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  options: DestinationOption[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  disabled?: boolean;
  emptyText?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label} <span className="text-[color:var(--admin-danger)]">*</span>
      </label>
      {loading ? (
        <div className={`${inputClass} flex items-center gap-2`} role="status">
          <Loader2
            className="h-4 w-4 animate-spin text-[color:var(--admin-accent)]"
            aria-hidden="true"
          />
          Memuat pilihan...
        </div>
      ) : error ? (
        <div className="space-y-2">
          <Alert tone="error">{error}</Alert>
          {onRetry ? (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Coba lagi
            </Button>
          ) : null}
        </div>
      ) : options.length === 0 ? (
        <Alert tone="warning">{emptyText}</Alert>
      ) : (
        <select
          id={id}
          name={id}
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={inputClass}
        >
          <option value="" disabled>
            {placeholder}
          </option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

export function DuplicateModal({
  target,
  onClose,
  onSuccess,
}: {
  target: DuplicateTarget;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [targetSchoolId, setTargetSchoolId] = useState("");
  const [targetCategoryId, setTargetCategoryId] = useState("");
  const [targetSubcategoryId, setTargetSubcategoryId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsCategory = target.sourceType !== "category";
  const needsSubcategory = target.sourceType === "lesson";

  const schoolsQuery = useQuery({
    queryKey: ["admin", "schools"],
    queryFn: () => api.admin.listSchools(),
    staleTime: 30_000,
  });
  const targetCategoriesQuery = useQuery({
    queryKey: ["admin", "categories", targetSchoolId],
    queryFn: () => api.admin.listCategories(targetSchoolId),
    enabled: needsCategory && targetSchoolId !== "",
  });
  const targetSubcategoriesQuery = useQuery({
    queryKey: ["admin", "subcategories", targetCategoryId],
    queryFn: () => api.admin.listSubcategories(targetCategoryId),
    enabled: needsSubcategory && targetCategoryId !== "",
  });

  const schoolOptions = (schoolsQuery.data ?? []).map((school) => ({
    value: school.id,
    label: school.is_active ? school.name : `${school.name} (Nonaktif)`,
  }));
  const categoryOptions = (targetCategoriesQuery.data ?? []).map((category) => ({
    value: category.id,
    label: category.title,
  }));
  const subcategoryOptions = (targetSubcategoriesQuery.data ?? []).map((subcategory) => ({
    value: subcategory.id,
    label: subcategory.title,
  }));

  const sourceLabel = sourceLabels[target.sourceType];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setError(null);

    let targetParentId = "";
    if (target.sourceType === "category") {
      targetParentId = targetSchoolId;
      if (!targetParentId) {
        setError("Pilih sekolah tujuan terlebih dahulu.");
        return;
      }
    } else if (target.sourceType === "subcategory") {
      targetParentId = targetCategoryId;
      if (!targetSchoolId) {
        setError("Pilih sekolah tujuan terlebih dahulu.");
        return;
      }
      if (!targetParentId) {
        setError("Pilih bidang tujuan terlebih dahulu.");
        return;
      }
    } else {
      targetParentId = targetSubcategoryId;
      if (!targetSchoolId) {
        setError("Pilih sekolah tujuan terlebih dahulu.");
        return;
      }
      if (!targetCategoryId) {
        setError("Pilih bidang tujuan terlebih dahulu.");
        return;
      }
      if (!targetParentId) {
        setError("Pilih sub-bidang tujuan terlebih dahulu.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const result = await api.admin.duplicate({
        source_type: target.sourceType,
        source_id: target.sourceId,
        target_parent_id: targetParentId,
      });
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      onSuccess(describeDuplicateResult(result));
    } catch (duplicateError) {
      setError(getErrorMessage(duplicateError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      busy={submitting}
      size="md"
      title="Duplikat / Salin Konten"
      description={`Salin ${sourceLabel.toLowerCase()} beserta seluruh isinya ke sekolah atau folder tujuan.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button type="submit" form="duplicate-form" loading={submitting}>
            <CopyPlus className="h-4 w-4" aria-hidden="true" />
            Salin Konten
          </Button>
        </>
      }
    >
      <form id="duplicate-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="admin-surface-soft rounded-xl px-4 py-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--admin-surface-solid)] text-[color:var(--admin-accent-text)] ring-1 ring-[color:var(--admin-border)]">
              <CopyPlus className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="admin-text-muted text-[11px] font-semibold uppercase tracking-wide">
                Sumber: {sourceLabel}
              </p>
              <p className="admin-heading mt-0.5 break-words text-sm font-semibold">
                {target.title}
              </p>
              <p className="admin-text-muted mt-1 text-xs leading-5">
                {copyDescriptions[target.sourceType]}
              </p>
            </div>
          </div>
        </div>

        <DestinationField
          id="duplicate-school"
          label="Sekolah Tujuan"
          value={targetSchoolId}
          placeholder="Pilih sekolah tujuan"
          options={schoolOptions}
          loading={schoolsQuery.isPending}
          error={schoolsQuery.isError ? getErrorMessage(schoolsQuery.error) : null}
          onRetry={() => {
            void schoolsQuery.refetch();
          }}
          disabled={submitting}
          emptyText="Belum ada sekolah tujuan."
          onChange={(value) => {
            setTargetSchoolId(value);
            setTargetCategoryId("");
            setTargetSubcategoryId("");
            setError(null);
          }}
        />

        {needsCategory && targetSchoolId ? (
          <DestinationField
            id="duplicate-category"
            label="Bidang Tujuan"
            value={targetCategoryId}
            placeholder="Pilih bidang tujuan"
            options={categoryOptions}
            loading={targetCategoriesQuery.isPending}
            error={
              targetCategoriesQuery.isError ? getErrorMessage(targetCategoriesQuery.error) : null
            }
            onRetry={() => {
              void targetCategoriesQuery.refetch();
            }}
            disabled={submitting}
            emptyText="Sekolah tujuan belum memiliki bidang utama. Buat bidang terlebih dahulu di sekolah tersebut."
            onChange={(value) => {
              setTargetCategoryId(value);
              setTargetSubcategoryId("");
              setError(null);
            }}
          />
        ) : null}

        {needsSubcategory && targetCategoryId ? (
          <DestinationField
            id="duplicate-subcategory"
            label="Sub-Bidang Tujuan"
            value={targetSubcategoryId}
            placeholder="Pilih sub-bidang tujuan"
            options={subcategoryOptions}
            loading={targetSubcategoriesQuery.isPending}
            error={
              targetSubcategoriesQuery.isError
                ? getErrorMessage(targetSubcategoriesQuery.error)
                : null
            }
            onRetry={() => {
              void targetSubcategoriesQuery.refetch();
            }}
            disabled={submitting}
            emptyText="Bidang tujuan belum memiliki sub-bidang. Buat sub-bidang terlebih dahulu di bidang tersebut."
            onChange={(value) => {
              setTargetSubcategoryId(value);
              setError(null);
            }}
          />
        ) : null}

        <p className="admin-text-muted text-xs leading-5">
          Kamu dapat menyalin ke sekolah atau folder yang sama; hasil salinan akan ditambahkan
          sebagai item baru.
        </p>

        {error ? <Alert tone="error">{error}</Alert> : null}
      </form>
    </Modal>
  );
}
