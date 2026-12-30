package richtext

import (
	stdhtml "html"
	"regexp"
	"strings"
	"unicode"
)

var (
	tagPattern  = regexp.MustCompile(`<[^>]*>`)
	imgPattern  = regexp.MustCompile(`(?i)<img\b`)
	mathPattern = regexp.MustCompile(`(?i)(?:data-latex\s*=|katex|data-type=["']math-(?:inline|block)["'])`)
	nbspPattern = regexp.MustCompile(`(?i)&nbsp;|&#160;`)
)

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
	stripped := tagPattern.ReplaceAllString(trimmed, " ")
	stripped = stdhtml.UnescapeString(stripped)
	stripped = nbspPattern.ReplaceAllString(stripped, " ")
	stripped = strings.ReplaceAll(stripped, "\u00a0", " ")
	return strings.IndexFunc(stripped, func(r rune) bool { return !unicode.IsSpace(r) }) >= 0
}

// IsSummaryLesson classifies a lesson from its editable content. A lesson
// without a real problem and without an answer key is a Materi Rangkuman.
func IsSummaryLesson(problemHTML *string, answerKey string) bool {
	problemHasContent := problemHTML != nil && HasContent(*problemHTML)
	return !problemHasContent && strings.TrimSpace(answerKey) == ""
}
