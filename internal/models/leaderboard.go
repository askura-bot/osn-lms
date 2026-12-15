package models

// LeaderboardEntry is one row of the per-school leaderboard. Rank is assigned
// in application order (1-based) after sorting by points then username.
type LeaderboardEntry struct {
	Rank        int     `json:"rank"`
	UserID      string  `json:"user_id"`
	Username    string  `json:"username"`
	FullName    *string `json:"full_name"`
	Class       *string `json:"class"`
	AvatarURL   *string `json:"avatar_url"`
	TotalPoints int     `json:"total_points"`
}
