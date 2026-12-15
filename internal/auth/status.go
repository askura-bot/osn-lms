package auth

// BlockedStatusMessage returns the user-facing message for accounts that must
// not be able to log in or access the API. The second return value reports
// whether access is blocked.
func BlockedStatusMessage(status string) (string, bool) {
	switch status {
	case "approved":
		return "", false
	case "pending":
		return "Akun Anda sedang menunggu persetujuan dari Guru/Tentor.", true
	case "rejected":
		return "Pendaftaran akun Anda ditolak. Hubungi Guru/Tentor untuk informasi lebih lanjut.", true
	case "suspended":
		return "Akun Anda sedang dinonaktifkan (Alumni/Nonaktif). Hubungi Guru/Tentor untuk informasi lebih lanjut.", true
	default:
		return "Status akun tidak dikenali. Hubungi Guru/Tentor untuk informasi lebih lanjut.", true
	}
}
