package handlers

import (
	"strings"
	"testing"

	"osn-lms/internal/richtext"
)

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

func katexHintHTML(formula string) string {
	return `<span class="math-inline" data-type="math-inline" data-latex="` + formula + `">` +
		`<span class="katex"><span class="katex-mathml"><math xmlns="http://www.w3.org/1998/Math/MathML">` +
		`<semantics><mrow><msup><mi>x</mi><mn>2</mn></msup></mrow><annotation encoding="application/x-tex">` +
		formula + `</annotation></semantics></math></span>` +
		`<span class="katex-html" aria-hidden="true"><span class="base"><span class="strut" style="height:0.8141em;"></span>` +
		`<span class="mord mathnormal">x</span><span class="msupsub"><span class="vlist-t"><span class="vlist-r">` +
		`<span class="vlist" style="height:0.8141em;"><span style="top:-3.063em;margin-right:0.05em;">` +
		`<span class="pstrut" style="height:2.7em;"></span><span class="sizing reset-size6 size3 mtight">` +
		`<span class="mord mtight">2</span></span></span></span></span></span></span></span></span></span></span>`
}

func TestNormalizedHintsAllowsLongRichTextHTML(t *testing.T) {
	var html strings.Builder
	html.WriteString("<p>Gunakan sifat eksponen untuk menyederhanakan bentuk berikut.</p>")
	for i := 0; i < 12; i++ {
		html.WriteString(katexHintHTML(`\frac{x^2 + y^2}{a^{n+1}}`))
		html.WriteString("<p>Langkah pengerjaan singkat.</p>")
	}
	hint := html.String()

	if len(hint) <= 5000 {
		t.Fatalf("test fixture HTML length = %d, want > 5000", len(hint))
	}
	if count := richtext.PlainTextRuneCount(hint); count >= 5000 {
		t.Fatalf("test fixture readable text = %d, want < 5000", count)
	}

	hints, message, ok := normalizedHintsValue([]string{hint})
	if !ok {
		t.Fatalf("normalizedHintsValue() rejected rich-text hint: %q", message)
	}
	if len(hints) != 1 || hints[0] != hint {
		t.Fatalf("normalizedHintsValue() did not preserve hint HTML")
	}
}

func TestNormalizedHintsRejectsLongPlainText(t *testing.T) {
	hint := "<p>" + strings.Repeat("a", 5001) + "</p>"
	_, message, ok := normalizedHintsValue([]string{hint})
	if ok {
		t.Fatal("normalizedHintsValue() accepted >5000 readable characters")
	}
	want := "Petunjuk ke-1 maksimal 5000 karakter teks (tidak termasuk markup HTML)."
	if message != want {
		t.Fatalf("message = %q, want %q", message, want)
	}
}

func TestNormalizedHintsRejectsOversizedHTML(t *testing.T) {
	hint := `<p data-pad="` + strings.Repeat("a", maxHintHTMLRunes) + `">ok</p>`
	_, message, ok := normalizedHintsValue([]string{hint})
	if ok {
		t.Fatal("normalizedHintsValue() accepted oversized HTML")
	}
	want := "Konten HTML petunjuk ke-1 terlalu besar (maksimal 100000 karakter)."
	if message != want {
		t.Fatalf("message = %q, want %q", message, want)
	}
}
