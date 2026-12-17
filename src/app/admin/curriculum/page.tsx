import AdminCurriculumClient from "./curriculum-client";

// Segmen /admin/* privat dan sepenuhnya bergantung pada auth + data API Go,
// sehingga validasi instant-navigation di-skip (lihat admin/layout.tsx).
export const instant = false;

export default function AdminCurriculumPage() {
  return <AdminCurriculumClient />;
}
