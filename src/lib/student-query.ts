export const studentTreeKey = ["student", "tree"] as const;

export const studentLeaderboardKey = ["student", "leaderboard"] as const;

export const studentLessonKey = (lessonId: string) => ["student", "lesson", lessonId] as const;

export const STUDENT_QUERY_STALE_TIME = 30_000;
