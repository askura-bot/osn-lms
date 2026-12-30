const BLOCK_HTML_START_RE =
  /^\s*<(?:p|h[1-6]|ul|ol|pre|blockquote|table|img|div|hr)\b/i;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Legacy hints were stored as plain text. New hints are stored as the HTML
 * produced by the Tiptap serializer. Wrap plain text so it still renders and
 * opens in the editor as paragraphs.
 */
export function normalizeRichTextHtml(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }
  if (BLOCK_HTML_START_RE.test(trimmed)) {
    return trimmed;
  }
  return `<p>${escapeHtml(trimmed).replace(/\r?\n/g, "<br>")}</p>`;
}

// Mirrors Go's unicode.IsSpace set (used by the backend richtext helper).
const GO_WHITESPACE_CHAR_RE =
  /[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/;
const GO_WHITESPACE_RE =
  /[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/g;

const NAMED_SPACE_ENTITIES: Record<string, string> = {
  nbsp: "\u00a0",
  nonbreakingspace: "\u00a0",
  ensp: "\u2002",
  emsp: "\u2003",
  emsp13: "\u2004",
  emsp14: "\u2005",
  numsp: "\u2007",
  puncsp: "\u2008",
  thinsp: "\u2009",
  hairsp: "\u200a",
  verythinspace: "\u200a",
  mediumspace: "\u205f",
  thickspace: "\u205f\u200a",
  tab: "\t",
  newline: "\n",
};

function decodeWhitespaceEntity(match: string, body: string): string {
  if (body.startsWith("#")) {
    const isHex = body[1] === "x" || body[1] === "X";
    const digits = isHex ? body.slice(2) : body.slice(1);
    const codePoint = Number.parseInt(digits, isHex ? 16 : 10);
    if (
      Number.isFinite(codePoint) &&
      codePoint >= 0 &&
      codePoint <= 0x10ffff
    ) {
      // Go's html.UnescapeString remaps Windows-1252 control references
      // (0x80-0x9F) to printable characters, so they are never whitespace.
      if (codePoint >= 0x80 && codePoint <= 0x9f) {
        return match;
      }
      const decoded = String.fromCodePoint(codePoint);
      return GO_WHITESPACE_CHAR_RE.test(decoded) ? " " : decoded;
    }
    return match;
  }
  return NAMED_SPACE_ENTITIES[body.toLowerCase()] ?? match;
}

/**
 * A block is considered empty when its HTML has no real text, image, or KaTeX
 * formula. This mirrors the Go helper used by lesson validation and scoring.
 */
export function hasRichContent(html: string): boolean {
  if (!html) {
    return false;
  }
  if (/<img\b/i.test(html)) {
    return true;
  }
  if (/katex/i.test(html)) {
    return true;
  }
  if (/data-latex\s*=/i.test(html)) {
    return true;
  }
  if (/data-type=["']math-(?:inline|block)["']/i.test(html)) {
    return true;
  }
  const text = html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]+);/gi, decodeWhitespaceEntity)
    .replace(GO_WHITESPACE_RE, "");
  return text.length > 0;
}
