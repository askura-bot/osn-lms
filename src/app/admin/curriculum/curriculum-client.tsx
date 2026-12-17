"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Copy,
  FolderOpen,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  School,
  Star,
  Trash2,
} from "lucide-react";
import {
  DeleteConfirmModal,
  DuplicateModal,
  FolderFormModal,
  LessonFormModal,
  type DeleteTarget,
  type DuplicateTarget,
  type FolderModalTarget,
  type LessonModalTarget,
} from "@/components/admin/curriculum-modals";
import { AdminNotice, type AdminNoticeData } from "@/components/admin/notice";
import { Alert, Button } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";

type ReorderLevel = "school" | "category" | "subcategory" | "lesson";

export default function AdminCurriculumPage() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string | null>(null);
  const [notice, setNotice] = useState<AdminNoticeData | null>(null);
  const [reordering, setReordering] = useState(false);

  const [folderModal, setFolderModal] = useState<FolderModalTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [duplicateTarget, setDuplicateTarget] = useState<DuplicateTarget | null>(null);
  const [lessonModal, setLessonModal] = useState<LessonModalTarget | null>(null);

  const schoolsQuery = useQuery({
    queryKey: ["admin", "schools"],
    queryFn: () => api.admin.listSchools(),
  });
  const categoriesQuery = useQuery({
    queryKey: ["admin", "categories", selectedSchoolId],
    queryFn: () => api.admin.listCategories(selectedSchoolId ?? undefined),
    enabled: Boolean(selectedSchoolId),
  });
  const subcategoriesQuery = useQuery({
    queryKey: ["admin", "subcategories", selectedCategoryId],
    queryFn: () => api.admin.listSubcategories(selectedCategoryId ?? undefined),
    enabled: Boolean(selectedCategoryId),
  });
  const lessonsQuery = useQuery({
    queryKey: ["admin", "lessons", selectedSubcategoryId],
    queryFn: () => api.admin.listLessons(selectedSubcategoryId ?? undefined),
    enabled: Boolean(selectedSubcategoryId),
  });

  const schools = schoolsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const subcategories = subcategoriesQuery.data ?? [];
  const lessons = lessonsQuery.data ?? [];

  const selectedSchool = schools.find((school) => school.id === selectedSchoolId) ?? null;
  const selectedCategory = categories.find((category) => category.id === selectedCategoryId) ?? null;
  const selectedSubcategory =
    subcategories.find((subcategory) => subcategory.id === selectedSubcategoryId) ?? null;

  function selectSchool(id: string) {
    if (id === selectedSchoolId) {
      return;
    }
    setSelectedSchoolId(id);
    setSelectedCategoryId(null);
    setSelectedSubcategoryId(null);
  }

  function selectCategory(id: string) {
    if (id === selectedCategoryId) {
      return;
    }
    setSelectedCategoryId(id);
    setSelectedSubcategoryId(null);
  }

  function selectSubcategory(id: string) {
    setSelectedSubcategoryId(id === selectedSubcategoryId ? null : id);
  }

  async function moveItem(
    level: ReorderLevel,
    items: Array<{ id: string }>,
    index: number,
    direction: -1 | 1,
  ) {
    if (reordering) {
      return;
    }
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) {
      return;
    }
    const ids = items.map((item) => item.id);
    const swapped = ids[index];
    ids[index] = ids[targetIndex];
    ids[targetIndex] = swapped;

    setNotice(null);
    setReordering(true);
    try {
      if (level === "school") {
        await api.admin.reorderSchools(ids);
      } else if (level === "category") {
        if (selectedSchoolId) {
          await api.admin.reorderCategories(selectedSchoolId, ids);
        }
      } else if (level === "subcategory") {
        if (selectedCategoryId) {
          await api.admin.reorderSubcategories(selectedCategoryId, ids);
        }
      } else if (selectedSubcategoryId) {
        await api.admin.reorderLessons(selectedSubcategoryId, ids);
      }
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
    } catch (reorderError) {
      setNotice({ tone: "error", text: getErrorMessage(reorderError) });
    } finally {
      setReordering(false);
    }
  }

  function handleModalSuccess(message: string) {
    setFolderModal(null);
    setLessonModal(null);
    setDuplicateTarget(null);
    setNotice({ tone: "success", text: message });
  }

  function handleDeleted(target: DeleteTarget, message: string) {
    setDeleteTarget(null);
    if (target.kind === "school" && selectedSchoolId === target.id) {
      setSelectedSchoolId(null);
      setSelectedCategoryId(null);
      setSelectedSubcategoryId(null);
    } else if (target.kind === "category" && selectedCategoryId === target.id) {
      setSelectedCategoryId(null);
      setSelectedSubcategoryId(null);
    } else if (target.kind === "subcategory" && selectedSubcategoryId === target.id) {
      setSelectedSubcategoryId(null);
    }
    setNotice({ tone: "success", text: message });
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
          Manajemen Kurikulum
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Kurikulum &amp; Materi
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
          Kelola hierarki Sekolah → Bidang Utama → Sub-Bidang → Materi. Pilih item pada tiap kolom
          untuk menelusuri isi folder, atau gunakan tombol aksi untuk menambah, mengedit, mengatur
          urutan, menduplikasi, dan menghapus.
        </p>
      </div>

      <AdminNotice notice={notice} onDismiss={() => setNotice(null)} />

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        <ColumnShell
          icon={<School className="h-4 w-4" aria-hidden="true" />}
          title="Sekolah"
          countLabel={`${schools.length} sekolah`}
          addLabel="Tambah"
          addTitle="Tambah sekolah"
          onAdd={() => setFolderModal({ kind: "school", mode: "create" })}
        >
          {schoolsQuery.isPending ? (
            <ColumnLoading label="Memuat sekolah..." />
          ) : schoolsQuery.isError ? (
            <ColumnError
              message={getErrorMessage(schoolsQuery.error)}
              onRetry={() => {
                void schoolsQuery.refetch();
              }}
            />
          ) : schools.length === 0 ? (
            <ColumnEmpty
              icon={<School className="h-5 w-5" aria-hidden="true" />}
              text="Belum ada sekolah. Tambahkan sekolah pertama untuk mulai menyusun kurikulum."
            />
          ) : (
            <ul className="space-y-1">
              {schools.map((school, index) => {
                const active = school.id === selectedSchoolId;
                return (
                  <li
                    key={school.id}
                    className={`rounded-xl border p-1.5 transition ${
                      active
                        ? "border-indigo-200 bg-indigo-50"
                        : "border-transparent hover:border-slate-200 hover:bg-slate-50/70"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectSchool(school.id)}
                      aria-pressed={active}
                      className="flex w-full items-start gap-2 rounded-lg px-1.5 py-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
                    >
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                          active ? "bg-white text-indigo-600 shadow-sm" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        <School className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block break-words text-sm font-semibold leading-5 ${
                            active ? "text-indigo-800" : "text-slate-800"
                          }`}
                        >
                          {school.name}
                        </span>
                        {school.description ? (
                          <span className="mt-0.5 line-clamp-1 block text-xs text-slate-500">
                            {school.description}
                          </span>
                        ) : null}
                        {!school.is_active ? (
                          <span className="mt-1 inline-flex items-center rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 ring-1 ring-slate-200">
                            Nonaktif
                          </span>
                        ) : null}
                      </span>
                    </button>
                    <RowActions
                      actions={[
                        {
                          label: "Naikkan urutan sekolah",
                          icon: <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () => {
                            void moveItem("school", schools, index, -1);
                          },
                          disabled: index === 0 || reordering,
                        },
                        {
                          label: "Turunkan urutan sekolah",
                          icon: <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () => {
                            void moveItem("school", schools, index, 1);
                          },
                          disabled: index === schools.length - 1 || reordering,
                        },
                        {
                          label: "Edit sekolah",
                          icon: <Pencil className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () => setFolderModal({ kind: "school", mode: "edit", school }),
                          tone: "primary",
                        },
                        {
                          label: "Hapus sekolah",
                          icon: <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () =>
                            setDeleteTarget({ kind: "school", id: school.id, title: school.name }),
                          tone: "danger",
                        },
                      ]}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </ColumnShell>

        <ColumnShell
          icon={<Layers className="h-4 w-4" aria-hidden="true" />}
          title="Bidang Utama"
          countLabel={
            selectedSchool && categoriesQuery.data ? `${categories.length} bidang` : null
          }
          addLabel="Tambah"
          addTitle={selectedSchool ? "Tambah bidang utama" : "Pilih sekolah terlebih dahulu"}
          addDisabled={!selectedSchool}
          onAdd={() => {
            if (selectedSchool) {
              setFolderModal({
                kind: "category",
                mode: "create",
                schoolId: selectedSchool.id,
                contextLabel: selectedSchool.name,
              });
            }
          }}
        >
          {!selectedSchool ? (
            <ColumnEmpty
              icon={<Layers className="h-5 w-5" aria-hidden="true" />}
              text="Pilih sekolah di kolom pertama untuk melihat bidang utamanya."
            />
          ) : categoriesQuery.isPending ? (
            <ColumnLoading label="Memuat bidang utama..." />
          ) : categoriesQuery.isError ? (
            <ColumnError
              message={getErrorMessage(categoriesQuery.error)}
              onRetry={() => {
                void categoriesQuery.refetch();
              }}
            />
          ) : categories.length === 0 ? (
            <ColumnEmpty
              icon={<Layers className="h-5 w-5" aria-hidden="true" />}
              text="Belum ada bidang utama di sekolah ini. Tambahkan bidang untuk mulai menyusun materi."
            />
          ) : (
            <ul className="space-y-1">
              {categories.map((category, index) => {
                const active = category.id === selectedCategoryId;
                return (
                  <li
                    key={category.id}
                    className={`rounded-xl border p-1.5 transition ${
                      active
                        ? "border-indigo-200 bg-indigo-50"
                        : "border-transparent hover:border-slate-200 hover:bg-slate-50/70"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectCategory(category.id)}
                      aria-pressed={active}
                      className="flex w-full items-start gap-2 rounded-lg px-1.5 py-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
                    >
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                          active ? "bg-white text-indigo-600 shadow-sm" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span
                        className={`min-w-0 flex-1 break-words text-sm font-semibold leading-5 ${
                          active ? "text-indigo-800" : "text-slate-800"
                        }`}
                      >
                        {category.title}
                      </span>
                    </button>
                    <RowActions
                      actions={[
                        {
                          label: "Naikkan urutan bidang",
                          icon: <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () => {
                            void moveItem("category", categories, index, -1);
                          },
                          disabled: index === 0 || reordering,
                        },
                        {
                          label: "Turunkan urutan bidang",
                          icon: <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () => {
                            void moveItem("category", categories, index, 1);
                          },
                          disabled: index === categories.length - 1 || reordering,
                        },
                        {
                          label: "Edit bidang utama",
                          icon: <Pencil className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () =>
                            setFolderModal({
                              kind: "category",
                              mode: "edit",
                              category,
                              contextLabel: selectedSchool?.name ?? "Sekolah",
                            }),
                          tone: "primary",
                        },
                        {
                          label: "Duplikat / Salin Konten",
                          icon: <Copy className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () =>
                            setDuplicateTarget({
                              sourceType: "category",
                              sourceId: category.id,
                              title: category.title,
                            }),
                        },
                        {
                          label: "Hapus bidang utama",
                          icon: <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () =>
                            setDeleteTarget({
                              kind: "category",
                              id: category.id,
                              title: category.title,
                            }),
                          tone: "danger",
                        },
                      ]}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </ColumnShell>

        <ColumnShell
          icon={<FolderOpen className="h-4 w-4" aria-hidden="true" />}
          title="Sub-Bidang"
          countLabel={
            selectedCategory && subcategoriesQuery.data ? `${subcategories.length} sub-bidang` : null
          }
          addLabel="Tambah"
          addTitle={selectedCategory ? "Tambah sub-bidang" : "Pilih bidang utama terlebih dahulu"}
          addDisabled={!selectedCategory}
          onAdd={() => {
            if (selectedCategory) {
              setFolderModal({
                kind: "subcategory",
                mode: "create",
                categoryId: selectedCategory.id,
                contextLabel: selectedCategory.title,
              });
            }
          }}
        >
          {!selectedCategory ? (
            <ColumnEmpty
              icon={<FolderOpen className="h-5 w-5" aria-hidden="true" />}
              text="Pilih bidang utama di kolom sebelumnya untuk melihat sub-bidangnya."
            />
          ) : subcategoriesQuery.isPending ? (
            <ColumnLoading label="Memuat sub-bidang..." />
          ) : subcategoriesQuery.isError ? (
            <ColumnError
              message={getErrorMessage(subcategoriesQuery.error)}
              onRetry={() => {
                void subcategoriesQuery.refetch();
              }}
            />
          ) : subcategories.length === 0 ? (
            <ColumnEmpty
              icon={<FolderOpen className="h-5 w-5" aria-hidden="true" />}
              text="Belum ada sub-bidang di bidang ini. Tambahkan sub-bidang untuk mengelompokkan materi."
            />
          ) : (
            <ul className="space-y-1">
              {subcategories.map((subcategory, index) => {
                const active = subcategory.id === selectedSubcategoryId;
                return (
                  <li
                    key={subcategory.id}
                    className={`rounded-xl border p-1.5 transition ${
                      active
                        ? "border-indigo-200 bg-indigo-50"
                        : "border-transparent hover:border-slate-200 hover:bg-slate-50/70"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectSubcategory(subcategory.id)}
                      aria-pressed={active}
                      className="flex w-full items-start gap-2 rounded-lg px-1.5 py-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
                    >
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                          active ? "bg-white text-indigo-600 shadow-sm" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span
                        className={`min-w-0 flex-1 break-words text-sm font-semibold leading-5 ${
                          active ? "text-indigo-800" : "text-slate-800"
                        }`}
                      >
                        {subcategory.title}
                      </span>
                    </button>
                    <RowActions
                      actions={[
                        {
                          label: "Naikkan urutan sub-bidang",
                          icon: <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () => {
                            void moveItem("subcategory", subcategories, index, -1);
                          },
                          disabled: index === 0 || reordering,
                        },
                        {
                          label: "Turunkan urutan sub-bidang",
                          icon: <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () => {
                            void moveItem("subcategory", subcategories, index, 1);
                          },
                          disabled: index === subcategories.length - 1 || reordering,
                        },
                        {
                          label: "Edit sub-bidang",
                          icon: <Pencil className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () =>
                            setFolderModal({
                              kind: "subcategory",
                              mode: "edit",
                              subcategory,
                              contextLabel: selectedCategory?.title ?? "Bidang",
                            }),
                          tone: "primary",
                        },
                        {
                          label: "Duplikat / Salin Konten",
                          icon: <Copy className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () =>
                            setDuplicateTarget({
                              sourceType: "subcategory",
                              sourceId: subcategory.id,
                              title: subcategory.title,
                            }),
                        },
                        {
                          label: "Hapus sub-bidang",
                          icon: <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () =>
                            setDeleteTarget({
                              kind: "subcategory",
                              id: subcategory.id,
                              title: subcategory.title,
                            }),
                          tone: "danger",
                        },
                      ]}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </ColumnShell>

        <ColumnShell
          icon={<BookOpen className="h-4 w-4" aria-hidden="true" />}
          title="Daftar Materi"
          countLabel={selectedSubcategory && lessonsQuery.data ? `${lessons.length} materi` : null}
          addLabel="Tambah"
          addTitle={selectedSubcategory ? "Tambah materi" : "Pilih sub-bidang terlebih dahulu"}
          addDisabled={!selectedSubcategory}
          onAdd={() => {
            if (selectedSubcategory) {
              setLessonModal({
                mode: "create",
                subcategoryId: selectedSubcategory.id,
                contextLabel: selectedSubcategory.title,
              });
            }
          }}
        >
          {!selectedSubcategory ? (
            <ColumnEmpty
              icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
              text="Pilih sub-bidang di kolom sebelumnya untuk melihat daftar materi."
            />
          ) : lessonsQuery.isPending ? (
            <ColumnLoading label="Memuat materi..." />
          ) : lessonsQuery.isError ? (
            <ColumnError
              message={getErrorMessage(lessonsQuery.error)}
              onRetry={() => {
                void lessonsQuery.refetch();
              }}
            />
          ) : lessons.length === 0 ? (
            <ColumnEmpty
              icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
              text="Belum ada materi di sub-bidang ini. Tambahkan materi pertama sebagai Draft."
            />
          ) : (
            <ul className="space-y-2">
              {lessons.map((lesson, index) => {
                const published = lesson.status === "published";
                const maxPoints = 1 + lesson.hint_count;
                return (
                  <li
                    key={lesson.id}
                    className="rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-sm shadow-slate-900/[0.02] transition hover:border-slate-300"
                  >
                    <Link
                      href={`/admin/lessons/${lesson.id}/edit`}
                      className="line-clamp-2 break-words text-sm font-semibold leading-5 text-slate-800 transition hover:text-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
                    >
                      {lesson.title}
                    </Link>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${
                          published
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : "bg-amber-50 text-amber-700 ring-amber-200"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            published ? "bg-emerald-500" : "bg-amber-500"
                          }`}
                          aria-hidden="true"
                        />
                        {published ? "Published" : "Draft"}
                      </span>
                      <span
                        title={`1 poin dasar + ${lesson.hint_count} petunjuk`}
                        className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-100"
                      >
                        <Star className="h-3 w-3" aria-hidden="true" />
                        Maks. {maxPoints} poin
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {lesson.hint_count} petunjuk · Total poin maksimal 1 + {lesson.hint_count}
                    </p>
                    <RowActions
                      actions={[
                        {
                          label: "Naikkan urutan materi",
                          icon: <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () => {
                            void moveItem("lesson", lessons, index, -1);
                          },
                          disabled: index === 0 || reordering,
                        },
                        {
                          label: "Turunkan urutan materi",
                          icon: <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () => {
                            void moveItem("lesson", lessons, index, 1);
                          },
                          disabled: index === lessons.length - 1 || reordering,
                        },
                        {
                          label: "Edit materi di editor",
                          icon: <Pencil className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () => router.push(`/admin/lessons/${lesson.id}/edit`),
                          tone: "primary",
                        },
                        {
                          label: "Duplikat / Salin Konten",
                          icon: <Copy className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () =>
                            setDuplicateTarget({
                              sourceType: "lesson",
                              sourceId: lesson.id,
                              title: lesson.title,
                            }),
                        },
                        {
                          label: "Hapus materi",
                          icon: <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />,
                          onClick: () =>
                            setDeleteTarget({
                              kind: "lesson",
                              id: lesson.id,
                              subcategoryId: lesson.subcategory_id,
                              title: lesson.title,
                            }),
                          tone: "danger",
                        },
                      ]}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </ColumnShell>
      </div>

      {folderModal ? (
        <FolderFormModal
          target={folderModal}
          onClose={() => setFolderModal(null)}
          onSuccess={handleModalSuccess}
        />
      ) : null}

      {lessonModal ? (
        <LessonFormModal
          target={lessonModal}
          onClose={() => setLessonModal(null)}
          onSuccess={handleModalSuccess}
        />
      ) : null}

      {duplicateTarget ? (
        <DuplicateModal
          target={duplicateTarget}
          onClose={() => setDuplicateTarget(null)}
          onSuccess={handleModalSuccess}
        />
      ) : null}

      {deleteTarget ? (
        <DeleteConfirmModal
          target={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={handleDeleted}
        />
      ) : null}
    </div>
  );
}

function ColumnShell({
  icon,
  title,
  countLabel,
  addLabel = "Tambah",
  onAdd,
  addDisabled = false,
  addTitle,
  children,
}: {
  icon: ReactNode;
  title: string;
  countLabel?: string | null;
  addLabel?: string;
  onAdd?: () => void;
  addDisabled?: boolean;
  addTitle?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex min-h-[24rem] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-900/[0.03]">
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            {icon}
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold tracking-tight text-slate-900">{title}</h2>
            {countLabel ? <p className="text-[11px] text-slate-500">{countLabel}</p> : null}
          </div>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={onAdd}
          disabled={addDisabled}
          title={addDisabled ? addTitle : undefined}
          className="px-2.5"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {addLabel}
        </Button>
      </div>
      <div className="max-h-[32rem] flex-1 overflow-y-auto p-2 lg:max-h-[34rem]">{children}</div>
    </section>
  );
}

function ColumnEmpty({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="flex h-full min-h-52 flex-col items-center justify-center gap-2 px-4 py-8 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-50 text-slate-400 ring-1 ring-slate-100">
        {icon}
      </span>
      <p className="max-w-[15rem] text-xs leading-5 text-slate-500">{text}</p>
    </div>
  );
}

function ColumnLoading({ label }: { label: string }) {
  return (
    <div className="flex min-h-52 flex-col items-center justify-center gap-2 text-xs text-slate-500">
      <Loader2 className="h-5 w-5 animate-spin text-indigo-600" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

function ColumnError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="space-y-2 p-2">
      <Alert tone="error">{message}</Alert>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        Coba lagi
      </Button>
    </div>
  );
}

interface RowAction {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "default" | "primary" | "danger";
}

function RowActions({ actions }: { actions: RowAction[] }) {
  return (
    <div className="mt-1 flex items-center justify-end gap-0.5 border-t border-slate-100 pt-1">
      {actions.map((action) => (
        <button
          key={action.label}
          type="button"
          title={action.label}
          aria-label={action.label}
          onClick={action.onClick}
          disabled={action.disabled}
          className={`flex h-7 w-7 items-center justify-center rounded-lg transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-35 ${
            action.tone === "danger"
              ? "text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              : action.tone === "primary"
                ? "text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          }`}
        >
          {action.icon}
        </button>
      ))}
    </div>
  );
}
