package handlers

import (
	"net/url"
	"regexp"
)

var (
	usernamePattern = regexp.MustCompile(`^[A-Za-z0-9_.-]{3,50}$`)
	uuidPattern     = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)
)

// Statuses that admins may set through PATCH /admin/students/{id}/status.
var adminSettableStatuses = map[string]struct{}{
	"approved":  {},
	"suspended": {},
	"pending":   {},
}

// Statuses accepted by the ?status= list filter.
var filterableStatuses = map[string]struct{}{
	"pending":   {},
	"approved":  {},
	"rejected":  {},
	"suspended": {},
}

func isUUID(value string) bool {
	return uuidPattern.MatchString(value)
}

func canAdminSetStatus(status string) bool {
	_, ok := adminSettableStatuses[status]
	return ok
}

func canFilterStatus(status string) bool {
	_, ok := filterableStatuses[status]
	return ok
}

func validateUsername(username string) (string, bool) {
	if !usernamePattern.MatchString(username) {
		return "Username harus 3-50 karakter dan hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung.", false
	}
	return "", true
}

func validatePassword(password string) (string, bool) {
	if len(password) < 8 {
		return "Password minimal 8 karakter.", false
	}
	// bcrypt only considers the first 72 bytes.
	if len(password) > 72 {
		return "Password maksimal 72 karakter.", false
	}
	return "", true
}

func validateFullName(fullName string) (string, bool) {
	length := len([]rune(fullName))
	if length == 0 {
		return "Nama lengkap wajib diisi.", false
	}
	if length > 120 {
		return "Nama lengkap maksimal 120 karakter.", false
	}
	return "", true
}

func validateClass(class string) (string, bool) {
	switch class {
	case "X", "XI":
		return "", true
	default:
		return "Kelas harus 'X' atau 'XI'.", false
	}
}

// validateAvatarURL allows an empty value (meaning "no avatar") or an absolute
// http(s) URL.
func validateAvatarURL(rawURL string) (string, bool) {
	if rawURL == "" {
		return "", true
	}
	if len(rawURL) > 2048 {
		return "URL foto profil terlalu panjang.", false
	}
	parsed, err := url.Parse(rawURL)
	if err != nil || parsed.Host == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return "URL foto profil tidak valid.", false
	}
	return "", true
}
