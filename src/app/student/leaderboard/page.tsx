import StudentLeaderboardClient from "./leaderboard-client";

// Segmen /student/* privat dan sepenuhnya bergantung pada auth + data API Go,
// sehingga validasi instant-navigation di-skip (lihat student/layout.tsx).
export const instant = false;

export default function StudentLeaderboardPage() {
  return <StudentLeaderboardClient />;
}
