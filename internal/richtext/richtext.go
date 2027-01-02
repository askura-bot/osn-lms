package richtext

import (
	stdhtml "html"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"
)

var (
	tagPattern  = regexp.MustCompile(`<[^>]*>`)
	imgPattern  = regexp.MustCompile(`(?i)<img\b`)
	mathPattern = regexp.MustCompile(`(?i)(?:data-latex\s*=|katex|data-type=["']math-(?:inline|block)["'])`)
	nbspPattern = regexp.MustCompile(`(?i)&nbsp;|&#160;`)
)

func plainText(value string) string {
	stripped := tagPattern.ReplaceAllString(value, "")
	stripped = stdhtml.UnescapeString(stripped)
	stripped = nbspPattern.ReplaceAllString(stripped, " ")
	return strings.ReplaceAll(stripped, "\u00a0", " ")
}

// PlainTextRuneCount returns the number of readable runes after stripping HTML
// tags and decoding entities. Rich-text markup, attributes (including
// data-latex), and rendered KaTeX elements are not counted as readable text.
func PlainTextRuneCount(value string) int {
	return utf8.RuneCountInString(strings.TrimSpace(plainText(value)))
}

// HasContent reports whether editor HTML contains real content. Empty Tiptap
// documents such as "<p></p>" and "<p><br></p>" are treated as empty, while
// images and KaTeX formulas count even though they have no visible text node.
func HasContent(value string) bool {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return false
	}
	if imgPattern.MatchString(trimmed) || mathPattern.MatchString(trimmed) {
		return true
	}
	stripped := plainText(trimmed)
	return strings.IndexFunc(stripped, func(r rune) bool { return !unicode.IsSpace(r) }) >= 0
}

// IsSummaryLesson classifies a lesson from its editable content. A lesson
// without a real problem and without an answer key is a Materi Rangkuman.
func IsSummaryLesson(problemHTML *string, answerKey string) bool {
	problemHasContent := problemHTML != nil && HasContent(*problemHTML)
	return !problemHasContent && strings.TrimSpace(answerKey) == ""
}
