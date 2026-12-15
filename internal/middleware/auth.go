package middleware

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"

	"osn-lms/internal/auth"
	"osn-lms/internal/httpx"
	"osn-lms/internal/models"
	"osn-lms/internal/store"
)

type userKey struct{}

// UserFromContext returns the authenticated user attached by Authenticate.
func UserFromContext(ctx context.Context) (*models.User, bool) {
	user, ok := ctx.Value(userKey{}).(*models.User)
	return user, ok
}

// Authenticate validates the Bearer token and then re-reads the user from the
// database so status changes (pending/rejected/suspended) and role changes take
// effect immediately instead of waiting for the token to expire.
func Authenticate(users *store.UserStore, secret []byte) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			raw := bearerToken(r)
			if raw == "" {
				httpx.WriteError(w, http.StatusUnauthorized, "Token autentikasi tidak ditemukan.")
				return
			}

			claims, err := auth.ParseToken(secret, raw)
			if err != nil || claims.Subject == "" {
				httpx.WriteError(w, http.StatusUnauthorized, "Sesi tidak valid atau sudah kedaluwarsa. Silakan login kembali.")
				return
			}

			user, err := users.GetByID(r.Context(), claims.Subject)
			if err != nil {
				if errors.Is(err, pgx.ErrNoRows) {
					httpx.WriteError(w, http.StatusUnauthorized, "Sesi tidak valid atau sudah kedaluwarsa. Silakan login kembali.")
					return
				}
				httpx.WriteError(w, http.StatusInternalServerError, "Terjadi kesalahan pada server.")
				return
			}

			if message, blocked := auth.BlockedStatusMessage(user.Status); blocked {
				httpx.WriteError(w, http.StatusForbidden, message)
				return
			}

			ctx := context.WithValue(r.Context(), userKey{}, &user)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// RequireRole restricts a route to the given roles (RBAC). Admin vs student
// separation is enforced with the authoritative role read from the database.
func RequireRole(roles ...string) func(http.Handler) http.Handler {
	allowed := make(map[string]struct{}, len(roles))
	for _, role := range roles {
		allowed[role] = struct{}{}
	}

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			user, ok := UserFromContext(r.Context())
			if !ok {
				httpx.WriteError(w, http.StatusUnauthorized, "Sesi tidak valid.")
				return
			}
			if _, ok := allowed[user.Role]; !ok {
				httpx.WriteError(w, http.StatusForbidden, "Anda tidak memiliki akses ke resource ini.")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func bearerToken(r *http.Request) string {
	header := r.Header.Get("Authorization")
	if len(header) < len("Bearer ") || !strings.EqualFold(header[:len("Bearer ")], "Bearer ") {
		return ""
	}
	return strings.TrimSpace(header[len("Bearer "):])
}
