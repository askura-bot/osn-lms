package handlers

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"osn-lms/internal/auth"
	"osn-lms/internal/httpx"
	"osn-lms/internal/middleware"
	"osn-lms/internal/store"
)

// dummyHash is compared against when a username is not found so that a failed
// login costs roughly the same time as a wrong password (timing side channel).
const dummyHash = "$2b$12$ygVYg02RCDOXxXA1eLm0IuOMA3PancdsXh6Q58.Ne7Jm/RKDX7vpC"

// AuthHandler implements /api/auth/register, /api/auth/login, /api/auth/me.
type AuthHandler struct {
	users     *store.UserStore
	jwtSecret []byte
	tokenTTL  time.Duration
}

func NewAuthHandler(users *store.UserStore, jwtSecret []byte, tokenTTL time.Duration) *AuthHandler {
	return &AuthHandler{users: users, jwtSecret: jwtSecret, tokenTTL: tokenTTL}
}

type credentials struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

// Register creates a student account with status 'pending'.
// POST /api/auth/register
func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var body credentials
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}

	username := strings.TrimSpace(body.Username)
	if message, ok := validateRegistration(username, body.Password); !ok {
		httpx.WriteError(w, http.StatusBadRequest, message)
		return
	}

	hash, err := auth.HashPassword(body.Password)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal memproses password.")
		return
	}

	user, err := h.users.CreateStudent(r.Context(), username, hash)
	if err != nil {
		if store.IsUniqueViolation(err) {
			httpx.WriteError(w, http.StatusConflict, "Username sudah digunakan.")
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal membuat akun.")
		return
	}

	httpx.WriteJSON(w, http.StatusCreated, map[string]any{"user": user})
}

// Login authenticates an admin or an approved student and returns a JWT.
// POST /api/auth/login
func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var body credentials
	if err := decodeJSON(w, r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Body permintaan tidak valid.")
		return
	}

	username := strings.TrimSpace(body.Username)
	if username == "" || body.Password == "" {
		httpx.WriteError(w, http.StatusBadRequest, "Username dan password wajib diisi.")
		return
	}

	user, err := h.users.GetByUsername(r.Context(), username)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			// Equalize timing with the wrong-password path.
			_ = auth.CheckPassword(dummyHash, body.Password)
			httpx.WriteError(w, http.StatusUnauthorized, "Username atau password salah.")
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "Terjadi kesalahan pada server.")
		return
	}

	if !auth.CheckPassword(user.PasswordHash, body.Password) {
		httpx.WriteError(w, http.StatusUnauthorized, "Username atau password salah.")
		return
	}

	if message, blocked := auth.BlockedStatusMessage(user.Status); blocked {
		httpx.WriteError(w, http.StatusForbidden, message)
		return
	}

	token, expiresAt, err := auth.NewToken(h.jwtSecret, user.ID, user.Role, h.tokenTTL)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Gagal membuat sesi login.")
		return
	}

	profile, err := h.users.GetProfile(r.Context(), user.ID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Terjadi kesalahan pada server.")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"token":      token,
		"token_type": "Bearer",
		"expires_at": expiresAt,
		"user":       profile,
	})
}

// Me returns the latest user record plus onboarding state.
// GET /api/auth/me (protected)
func (h *AuthHandler) Me(w http.ResponseWriter, r *http.Request) {
	current, ok := middleware.UserFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "Sesi tidak valid.")
		return
	}

	profile, err := h.users.GetProfile(r.Context(), current.ID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			httpx.WriteError(w, http.StatusUnauthorized, "Sesi tidak valid atau sudah kedaluwarsa. Silakan login kembali.")
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "Terjadi kesalahan pada server.")
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"user": profile})
}

func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) error {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	dec := json.NewDecoder(r.Body)
	return dec.Decode(dst)
}

func validateRegistration(username, password string) (string, bool) {
	if message, ok := validateUsername(username); !ok {
		return message, false
	}
	return validatePassword(password)
}
