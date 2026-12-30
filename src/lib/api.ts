import type {
  AdminSchool,
  AdminSettableStatus,
  Category,
  CategoryInput,
  Credentials,
  DuplicateInput,
  DuplicateResult,
  HintUnlock,
  Lesson,
  LessonAutosaveInput,
  LessonCreateInput,
  LessonSummary,
  LessonUpdateInput,
  LoginResponse,
  OnboardingInput,
  ProfileUpdateInput,
  School,
  SchoolInput,
  StudentLeaderboard,
  StudentLesson,
  StudentTree,
  StudentsListResponse,
  Subcategory,
  SubcategoryInput,
  SubmitResult,
  SummaryCompletion,
  UpdateStudentCredentialsInput,
  UpdateStudentSchoolInput,
  UploadBucket,
  UploadResult,
  User,
} from "./types";

const TOKEN_STORAGE_KEY = "osn_lms_token";
const API_PREFIX = "/api";

type AuthListener = () => void;

const tokenListeners = new Set<AuthListener>();

function emitTokenChange(): void {
  for (const listener of tokenListeners) {
    listener();
  }
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readStoredToken(): string | null {
  const storage = getStorage();
  if (!storage) {
    return null;
  }
  try {
    return storage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    if (token === null) {
      storage.removeItem(TOKEN_STORAGE_KEY);
    } else {
      storage.setItem(TOKEN_STORAGE_KEY, token);
    }
  } catch {
    return;
  }
}

export function subscribeAuthToken(listener: AuthListener): () => void {
  tokenListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      tokenListeners.delete(listener);
    };
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === TOKEN_STORAGE_KEY || event.key === null) {
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    tokenListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

export function getAuthTokenSnapshot(): string | null {
  return readStoredToken();
}

export function setAuthToken(token: string): void {
  writeStoredToken(token);
  emitTokenChange();
}

export function clearAuthToken(): void {
  writeStoredToken(null);
  emitTokenChange();
}

export type BlockedStatus = "pending" | "suspended" | "rejected";

export function classifyBlockedMessage(message: string): BlockedStatus | null {
  const normalized = message.toLowerCase();
  if (normalized.includes("menunggu persetujuan")) {
    return "pending";
  }
  if (normalized.includes("dinonaktifkan")) {
    return "suspended";
  }
  if (normalized.includes("ditolak")) {
    return "rejected";
  }
  return null;
}

interface ApiErrorOptions {
  payload?: unknown;
  retryAfterSeconds?: number | null;
  cooldownSeconds?: number | null;
}

export class ApiError extends Error {
  readonly status: number;
  readonly payload: unknown;
  readonly retryAfterSeconds: number | null;
  readonly cooldownSeconds: number | null;

  constructor(status: number, message: string, options: ApiErrorOptions = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = options.payload ?? null;
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
    this.cooldownSeconds = options.cooldownSeconds ?? null;
  }

  get isRateLimited(): boolean {
    return this.status === 429;
  }
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return "Terjadi kesalahan. Silakan coba lagi.";
}

interface ErrorPayload {
  error?: unknown;
  cooldown_seconds?: unknown;
}

function extractServerError(payload: unknown): string | null {
  if (payload && typeof payload === "object" && "error" in payload) {
    const value = (payload as ErrorPayload).error;
    if (typeof value === "string" && value.trim() !== "") {
      return value;
    }
  }
  if (typeof payload === "string" && payload.trim() !== "" && payload.length <= 200) {
    return payload;
  }
  return null;
}

function parseCooldownSeconds(payload: unknown): number | null {
  if (payload && typeof payload === "object" && "cooldown_seconds" in payload) {
    const value = (payload as ErrorPayload).cooldown_seconds;
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      return Math.ceil(value);
    }
  }
  return null;
}

function parseRetryAfter(headerValue: string | null): number | null {
  if (!headerValue) {
    return null;
  }
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.ceil(seconds);
  }
  const date = Date.parse(headerValue);
  if (!Number.isNaN(date)) {
    return Math.max(0, Math.ceil((date - Date.now()) / 1000));
  }
  return null;
}

function fallbackMessage(status: number, retryAfterSeconds: number | null): string {
  switch (status) {
    case 400:
      return "Permintaan tidak valid.";
    case 401:
      return "Sesi tidak valid atau sudah kedaluwarsa. Silakan login kembali.";
    case 403:
      return "Anda tidak memiliki akses untuk tindakan ini.";
    case 404:
      return "Data yang diminta tidak ditemukan.";
    case 409:
      return "Permintaan bertentangan dengan status data saat ini.";
    case 413:
      return "Ukuran file terlalu besar.";
    case 429:
      return typeof retryAfterSeconds === "number"
        ? `Terlalu banyak percobaan. Coba lagi dalam ${retryAfterSeconds} detik.`
        : "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
    default:
      return "Terjadi kesalahan pada server. Silakan coba lagi.";
  }
}

function redirectTo(path: string): void {
  if (typeof window === "undefined") {
    return;
  }
  if (window.location.pathname === path) {
    return;
  }
  window.location.replace(path);
}

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text === "") {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

async function handleErrorResponse(response: Response, hadToken: boolean): Promise<never> {
  const payload = await parseBody(response);
  const cooldownSeconds = parseCooldownSeconds(payload);
  const retryAfterSeconds = cooldownSeconds ?? parseRetryAfter(response.headers.get("Retry-After"));
  const message = extractServerError(payload) ?? fallbackMessage(response.status, retryAfterSeconds);
  const options: ApiErrorOptions = { payload, cooldownSeconds, retryAfterSeconds };

  if (response.status === 401) {
    if (hadToken) {
      clearAuthToken();
      const pathname = window.location.pathname;
      if (pathname !== "/login" && pathname !== "/register") {
        redirectTo("/login");
      }
    }
    throw new ApiError(401, message, options);
  }

  if (response.status === 403) {
    const blocked = classifyBlockedMessage(message);
    if (blocked === "pending" || blocked === "suspended") {
      if (hadToken) {
        clearAuthToken();
      }
      redirectTo(blocked === "pending" ? "/pending" : "/suspended");
    }
    throw new ApiError(403, message, options);
  }

  throw new ApiError(response.status, message, options);
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  formData?: FormData;
  auth?: boolean;
  signal?: AbortSignal;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, formData, auth = true, signal } = options;
  const headers: Record<string, string> = { Accept: "application/json" };
  let requestBody: BodyInit | undefined;

  if (formData) {
    requestBody = formData;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    requestBody = JSON.stringify(body);
  }

  const token = auth ? readStoredToken() : null;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_PREFIX}${path}`, {
      method,
      headers,
      body: requestBody,
      signal,
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError(0, "Tidak dapat terhubung ke server. Periksa koneksi internetmu lalu coba lagi.");
  }

  if (!response.ok) {
    return await handleErrorResponse(response, Boolean(token));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = await parseBody(response);
  return payload as T;
}

function withQuery(path: string, params: Record<string, string | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) {
      search.set(key, value);
    }
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

export const api = {
  auth: {
    register(input: Credentials): Promise<User> {
      return request<{ user: User }>("/auth/register", {
        method: "POST",
        body: input,
        auth: false,
      }).then((response) => response.user);
    },
    login(input: Credentials): Promise<LoginResponse> {
      return request<LoginResponse>("/auth/login", {
        method: "POST",
        body: input,
        auth: false,
      });
    },
    me(): Promise<User> {
      return request<{ user: User }>("/auth/me").then((response) => response.user);
    },
  },
  schools: {
    listPublic(): Promise<School[]> {
      return request<{ schools: School[] }>("/schools/public", { auth: false }).then(
        (response) => response.schools,
      );
    },
  },
  student: {
    onboarding(input: OnboardingInput): Promise<User> {
      return request<{ user: User }>("/student/onboarding", {
        method: "POST",
        body: input,
      }).then((response) => response.user);
    },
    updateProfile(input: ProfileUpdateInput): Promise<User> {
      return request<{ user: User }>("/student/profile", {
        method: "PUT",
        body: input,
      }).then((response) => response.user);
    },
    tree(): Promise<StudentTree> {
      return request<StudentTree>("/student/tree");
    },
    lesson(lessonId: string): Promise<StudentLesson> {
      return request<{ lesson: StudentLesson }>(`/student/lessons/${lessonId}`).then(
        (response) => response.lesson,
      );
    },
    unlockHint(lessonId: string): Promise<HintUnlock> {
      return request<HintUnlock>(`/student/lessons/${lessonId}/unlock-hint`, {
        method: "POST",
      });
    },
    submitAnswer(lessonId: string, answer: string): Promise<SubmitResult> {
      return request<SubmitResult>(`/student/lessons/${lessonId}/submit`, {
        method: "POST",
        body: { answer },
      });
    },
    completeSummary(lessonId: string): Promise<SummaryCompletion> {
      return request<SummaryCompletion>(`/student/lessons/${lessonId}/complete`, {
        method: "POST",
      });
    },
    leaderboard(): Promise<StudentLeaderboard> {
      return request<StudentLeaderboard>("/student/leaderboard");
    },
  },
  upload(file: File, bucket: UploadBucket): Promise<UploadResult> {
    const formData = new FormData();
    formData.append("bucket", bucket);
    formData.append("file", file, file.name || "image.webp");
    return request<UploadResult>("/upload", { method: "POST", formData });
  },
  admin: {
    listSchools(): Promise<AdminSchool[]> {
      return request<{ schools: AdminSchool[] }>("/admin/schools").then((response) => response.schools);
    },
    createSchool(input: SchoolInput): Promise<AdminSchool> {
      return request<{ school: AdminSchool }>("/admin/schools", {
        method: "POST",
        body: input,
      }).then((response) => response.school);
    },
    updateSchool(id: string, input: SchoolInput): Promise<AdminSchool> {
      return request<{ school: AdminSchool }>(`/admin/schools/${id}`, {
        method: "PUT",
        body: input,
      }).then((response) => response.school);
    },
    deleteSchool(id: string): Promise<void> {
      return request<void>(`/admin/schools/${id}`, { method: "DELETE" });
    },
    reorderSchools(ids: string[]): Promise<void> {
      return request<void>("/admin/schools/reorder", { method: "PATCH", body: { ids } });
    },
    listCategories(schoolId?: string): Promise<Category[]> {
      return request<{ categories: Category[] }>(
        withQuery("/admin/categories", { school_id: schoolId }),
      ).then((response) => response.categories);
    },
    createCategory(input: CategoryInput): Promise<Category> {
      return request<{ category: Category }>("/admin/categories", {
        method: "POST",
        body: input,
      }).then((response) => response.category);
    },
    updateCategory(id: string, input: CategoryInput): Promise<Category> {
      return request<{ category: Category }>(`/admin/categories/${id}`, {
        method: "PUT",
        body: input,
      }).then((response) => response.category);
    },
    deleteCategory(id: string): Promise<void> {
      return request<void>(`/admin/categories/${id}`, { method: "DELETE" });
    },
    reorderCategories(schoolId: string, ids: string[]): Promise<void> {
      return request<void>("/admin/categories/reorder", {
        method: "PATCH",
        body: { school_id: schoolId, ids },
      });
    },
    listSubcategories(categoryId?: string): Promise<Subcategory[]> {
      return request<{ subcategories: Subcategory[] }>(
        withQuery("/admin/subcategories", { category_id: categoryId }),
      ).then((response) => response.subcategories);
    },
    createSubcategory(input: SubcategoryInput): Promise<Subcategory> {
      return request<{ subcategory: Subcategory }>("/admin/subcategories", {
        method: "POST",
        body: input,
      }).then((response) => response.subcategory);
    },
    updateSubcategory(id: string, input: SubcategoryInput): Promise<Subcategory> {
      return request<{ subcategory: Subcategory }>(`/admin/subcategories/${id}`, {
        method: "PUT",
        body: input,
      }).then((response) => response.subcategory);
    },
    deleteSubcategory(id: string): Promise<void> {
      return request<void>(`/admin/subcategories/${id}`, { method: "DELETE" });
    },
    reorderSubcategories(categoryId: string, ids: string[]): Promise<void> {
      return request<void>("/admin/subcategories/reorder", {
        method: "PATCH",
        body: { category_id: categoryId, ids },
      });
    },
    listLessons(subcategoryId?: string): Promise<LessonSummary[]> {
      return request<{ lessons: LessonSummary[] }>(
        withQuery("/admin/lessons", { subcategory_id: subcategoryId }),
      ).then((response) => response.lessons);
    },
    getLesson(id: string): Promise<Lesson> {
      return request<{ lesson: Lesson }>(`/admin/lessons/${id}`).then(
        (response) => response.lesson,
      );
    },
    createLesson(input: LessonCreateInput): Promise<Lesson> {
      return request<{ lesson: Lesson }>("/admin/lessons", { method: "POST", body: input }).then(
        (response) => response.lesson,
      );
    },
    updateLesson(id: string, input: LessonUpdateInput): Promise<Lesson> {
      return request<{ lesson: Lesson }>(`/admin/lessons/${id}`, {
        method: "PUT",
        body: input,
      }).then((response) => response.lesson);
    },
    autosaveLesson(id: string, input: LessonAutosaveInput): Promise<Lesson> {
      return request<{ lesson: Lesson }>(`/admin/lessons/${id}/autosave`, {
        method: "PATCH",
        body: input,
      }).then((response) => response.lesson);
    },
    deleteLesson(id: string): Promise<void> {
      return request<void>(`/admin/lessons/${id}`, { method: "DELETE" });
    },
    reorderLessons(subcategoryId: string, ids: string[]): Promise<void> {
      return request<void>("/admin/lessons/reorder", {
        method: "PATCH",
        body: { subcategory_id: subcategoryId, ids },
      });
    },
    duplicate(input: DuplicateInput): Promise<DuplicateResult> {
      return request<DuplicateResult>("/admin/duplicate", { method: "POST", body: input });
    },
    students: {
      list(params?: { status?: string; school_id?: string }): Promise<StudentsListResponse> {
        return request<StudentsListResponse>(
          withQuery("/admin/students", {
            status: params?.status,
            school_id: params?.school_id,
          }),
        );
      },
      updateStatus(studentId: string, status: AdminSettableStatus): Promise<void> {
        return request<unknown>(`/admin/students/${studentId}/status`, {
          method: "PATCH",
          body: { status },
        }).then(() => undefined);
      },
      updateSchool(studentId: string, input: UpdateStudentSchoolInput): Promise<void> {
        return request<unknown>(`/admin/students/${studentId}/school`, {
          method: "PATCH",
          body: input,
        }).then(() => undefined);
      },
      updateCredentials(studentId: string, input: UpdateStudentCredentialsInput): Promise<void> {
        return request<unknown>(`/admin/students/${studentId}/credentials`, {
          method: "PATCH",
          body: input,
        }).then(() => undefined);
      },
    },
  },
};
