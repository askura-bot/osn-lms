package richtext

import "testing"

func intPtr(value string) *string {
	return &value
}

func TestHasContent(t *testing.T) {
	cases := []struct {
		name string
		html string
		want bool
	}{
		{name: "empty", html: "", want: false},
		{name: "whitespace", html: "  \n\t ", want: false},
		{name: "empty paragraph", html: "<p></p>", want: false},
		{name: "line break", html: "<p><br></p>", want: false},
		{name: "nbsp", html: "<p>&nbsp;</p>", want: false},
		{name: "unicode whitespace", html: "<p>&#x2003;&ThinSpace;</p>", want: false},
		{name: "windows-1252 numeric ref is content", html: "<p>&#133;</p>", want: true},
		{name: "zero width format char is content", html: "<p>&#xFEFF;</p>", want: true},
		{name: "text", html: "<p>Halo</p>", want: true},
		{name: "image", html: `<p><img src="/x.webp"></p>`, want: true},
		{name: "katex class", html: `<span class="katex"></span>`, want: true},
		{name: "data latex", html: `<span data-latex="x^2"></span>`, want: true},
		{name: "tiptap math", html: `<span data-type="math-inline"></span>`, want: true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := HasContent(tc.html); got != tc.want {
				t.Fatalf("HasContent(%q) = %v, want %v", tc.html, got, tc.want)
			}
		})
	}
}

func TestPlainTextRuneCount(t *testing.T) {
	cases := []struct {
		name string
		html string
		want int
	}{
		{name: "empty", html: "", want: 0},
		{name: "tags ignored", html: "<p>Halo <strong>dunia</strong></p>", want: 10},
		{name: "entities decoded", html: "<p>A &amp; B</p>", want: 5},
		{name: "attributes ignored", html: `<p style="color:red" data-latex="x^2">ok</p>`, want: 2},
		{
			name: "katex markup ignored",
			html: `<span class="math-inline" data-type="math-inline" data-latex="x^2"><span class="katex"><span class="katex-html" aria-hidden="true"><span class="base"><span class="mord mathnormal">x</span><span class="msupsub">2</span></span></span></span></span>`,
			want: 2,
		},
		{name: "unicode runes", html: "<p>é😀</p>", want: 2},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := PlainTextRuneCount(tc.html); got != tc.want {
				t.Fatalf("PlainTextRuneCount(%q) = %d, want %d", tc.html, got, tc.want)
			}
		})
	}
}

func TestIsSummaryLesson(t *testing.T) {
	if !IsSummaryLesson(intPtr("<p><br></p>"), "") {
		t.Fatal("empty problem and key should be a summary")
	}
	if IsSummaryLesson(intPtr("<p>Soal</p>"), "") {
		t.Fatal("problem without key is not a summary")
	}
	if IsSummaryLesson(intPtr(""), "JAWABAN") {
		t.Fatal("key without problem is not a summary")
	}
	if IsSummaryLesson(intPtr("<p>Soal</p>"), "JAWABAN") {
		t.Fatal("paired problem and key is not a summary")
	}
	if !IsSummaryLesson(nil, "   ") {
		t.Fatal("nil problem and blank key should be a summary")
	}
}
