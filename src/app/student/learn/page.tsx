import StudentLearnClient from "./learn-client";

// Segmen /student/* privat dan sepenuhnya bergantung pada auth + data API Go,
// sehingga validasi instant-navigation di-skip (lihat student/layout.tsx).
export const instant = false;

export default function StudentLearnPage() {
  return <StudentLearnClient />;
}
