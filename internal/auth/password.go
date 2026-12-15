package auth

import "golang.org/x/crypto/bcrypt"

// PasswordCost matches the cost used by the seeded admin account.
const PasswordCost = 12

// HashPassword returns a bcrypt hash for the given plain-text password.
func HashPassword(password string) (string, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), PasswordCost)
	if err != nil {
		return "", err
	}
	return string(hash), nil
}

// CheckPassword reports whether password matches the stored bcrypt hash.
func CheckPassword(hash, password string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) == nil
}
