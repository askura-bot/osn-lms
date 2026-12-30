package handlers

import "testing"

func textPtr(value string) *string {
	return &value
}

func TestValidatePublishedLesson(t *testing.T) {
	content := textPtr("<p>Materi</p>")
	empty := textPtr("<p><br></p>")

	cases := []struct {
		name        string
		title       string
		content     *string
		problem     *string
		answerKey   string
		wantMessage string
	}{
		{
			name:        "summary",
			title:       "Rangkuman",
			content:     content,
			problem:     empty,
			wantMessage: "",
		},
		{
			name:        "normal lesson",
			title:       "Soal",
			content:     content,
			problem:     textPtr("<p>Hitung</p>"),
			answerKey:   "42",
			wantMessage: "",
		},
		{
			name:        "missing content",
			title:       "Materi",
			content:     empty,
			problem:     empty,
			wantMessage: "Penjelasan materi wajib diisi sebelum materi dipublikasikan.",
		},
		{
			name:        "problem without key",
			title:       "Materi",
			content:     content,
			problem:     textPtr("<p>Hitung</p>"),
			wantMessage: "Kunci jawaban wajib diisi jika soal latihan diisi.",
		},
		{
			name:        "key without problem",
			title:       "Materi",
			content:     content,
			problem:     empty,
			answerKey:   "42",
			wantMessage: "Soal latihan wajib diisi jika kunci jawaban diisi.",
		},
		{
			name:        "missing title",
			title:       " ",
			content:     content,
			problem:     empty,
			wantMessage: "Judul materi wajib diisi.",
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := validatePublishedLesson(tc.title, tc.content, tc.problem, tc.answerKey); got != tc.wantMessage {
				t.Fatalf("validatePublishedLesson() = %q, want %q", got, tc.wantMessage)
			}
		})
	}
}
