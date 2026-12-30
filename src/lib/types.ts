export type UserRole = "student" | "admin";

export type AccountStatus = "pending" | "approved" | "rejected" | "suspended";

export type GradeLevel = "X" | "XI";

export interface User {
  id: string;
  username: string;
  role: UserRole | string;
  status: AccountStatus | string;
  school_id: string | null;
  full_name: string | null;
  class: GradeLevel | string | null;
  avatar_url: string | null;
  is_profile_completed: boolean;
  total_points: number;
  created_at: string;
  updated_at: string;
  school_name?: string | null;
}

export interface Credentials {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  token_type: string;
  expires_at: string;
  user: User;
}

export interface School {
  id: string;
  name: string;
}

export interface OnboardingInput {
  full_name: string;
  class: GradeLevel;
  school_id: string;
  avatar_url: string;
}

export interface ProfileUpdateInput {
  full_name: string;
  class: GradeLevel;
  avatar_url: string;
}

export type UploadBucket = "avatars" | "lesson-assets";

export interface UploadResult {
  url: string;
  bucket: UploadBucket;
  path: string;
}

export type LessonStatus = "draft" | "published";

export interface LessonHint {
  id: string;
  hint_order: number;
  hint_text: string;
}

export interface Lesson {
  id: string;
  subcategory_id: string;
  title: string;
  status: LessonStatus | string;
  order_index: number;
  content_json: Record<string, unknown>;
  content_html: string | null;
  problem_json: Record<string, unknown>;
  problem_html: string | null;
  answer_key: string;
  explanation_json: Record<string, unknown>;
  explanation_html: string | null;
  created_at: string;
  updated_at: string;
  hints: LessonHint[] | null;
}

export interface AdminSchool {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  order_index: number;
}

export interface Category {
  id: string;
  school_id: string;
  title: string;
  order_index: number;
}

export interface Subcategory {
  id: string;
  category_id: string;
  title: string;
  order_index: number;
}

export interface LessonSummary {
  id: string;
  subcategory_id: string;
  title: string;
  status: LessonStatus | string;
  order_index: number;
  hint_count: number;
  updated_at: string;
}

export type DuplicateSourceType = "category" | "subcategory" | "lesson";

export interface DuplicateCounts {
  categories: number;
  subcategories: number;
  lessons: number;
  hints: number;
}

export interface DuplicateResult {
  source_type: DuplicateSourceType | string;
  new_id: string;
  copied: DuplicateCounts;
}

export interface SchoolInput {
  name: string;
  description?: string | null;
  is_active?: boolean;
}

export interface CategoryInput {
  school_id: string;
  title: string;
}

export interface SubcategoryInput {
  category_id: string;
  title: string;
}

export interface LessonCreateInput {
  subcategory_id: string;
  title: string;
  status?: LessonStatus;
  content_json?: Record<string, unknown>;
  problem_json?: Record<string, unknown>;
  explanation_json?: Record<string, unknown>;
}

export interface LessonUpdateInput {
  title?: string;
  status?: LessonStatus;
  content_json?: Record<string, unknown>;
  content_html?: string | null;
  problem_json?: Record<string, unknown>;
  problem_html?: string | null;
  answer_key?: string;
  explanation_json?: Record<string, unknown>;
  explanation_html?: string | null;
  hints?: string[];
}

export type LessonAutosaveInput = Omit<LessonUpdateInput, "status">;

export interface DuplicateInput {
  source_type: DuplicateSourceType;
  source_id: string;
  target_parent_id: string;
}

export interface StudentsListResponse {
  students: User[];
  total: number;
}

export type AdminSettableStatus = "approved" | "suspended" | "pending";

export interface UpdateStudentSchoolInput {
  school_id: string;
}

export interface UpdateStudentCredentialsInput {
  username?: string;
  password?: string;
}

export interface TreeLesson {
  id: string;
  title: string;
  order_index: number;
  is_solved: boolean;
  is_summary: boolean;
  point_value: number | null;
}

export interface TreeSubcategory {
  id: string;
  title: string;
  order_index: number;
  lessons: TreeLesson[];
}

export interface TreeCategory {
  id: string;
  title: string;
  order_index: number;
  subcategories: TreeSubcategory[];
}

export interface StudentTree {
  school_id: string;
  categories: TreeCategory[];
}

export interface OpenedHint {
  hint_order: number;
  hint_text: string;
}

export interface StudentLesson {
  id: string;
  title: string;
  content_html: string | null;
  problem_html: string | null;
  total_hints: number;
  hints_opened: number;
  opened_hints: OpenedHint[];
  is_solved: boolean;
  is_summary: boolean;
  point_value: number | null;
  points_earned: number | null;
  cooldown_seconds: number;
  prev_lesson_id: string | null;
  next_lesson_id: string | null;
  answer_key?: string | null;
  explanation_html?: string | null;
}

export interface HintUnlock {
  hint_order: number;
  hint_text: string;
  hints_opened: number;
  total_hints: number;
}

export interface SummaryCompletion {
  is_solved: boolean;
  is_summary: boolean;
  points_earned: number;
  awarded_points: number;
  total_points: number;
}

export interface SubmitResult {
  is_correct: boolean;
  is_solved: boolean;
  points_earned: number | null;
  cooldown_seconds: number;
  answer_key?: string | null;
  explanation_html?: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  username: string;
  full_name: string | null;
  class: string | null;
  avatar_url: string | null;
  total_points: number;
}

export interface StudentLeaderboard {
  school_id: string;
  leaderboard: LeaderboardEntry[];
}
