package models

import "time"

// User maps the public.users row. PasswordHash is never serialized.
type User struct {
	ID                 string    `json:"id"`
	Username           string    `json:"username"`
	PasswordHash       string    `json:"-"`
	Role               string    `json:"role"`
	Status             string    `json:"status"`
	SchoolID           *string   `json:"school_id"`
	FullName           *string   `json:"full_name"`
	Class              *string   `json:"class"`
	AvatarURL          *string   `json:"avatar_url"`
	IsProfileCompleted bool      `json:"is_profile_completed"`
	TotalPoints        int       `json:"total_points"`
	CreatedAt          time.Time `json:"created_at"`
	UpdatedAt          time.Time `json:"updated_at"`
}

// Profile is the user record plus resolved school data used by /api/auth/me.
type Profile struct {
	User
	SchoolName *string `json:"school_name"`
}
